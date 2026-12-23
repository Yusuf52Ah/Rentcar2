'use strict';

const { isAdminSession } = require('./admin-auth.cjs');

const ADDONS = {
  driver: { label: 'Haydovchi bilan', price: 30, kind: 'daily' },
  airport: { label: 'Aeroportdan kutib olish', price: 20, kind: 'once' },
  seat: { label: 'Bolalar o‘rindig‘i', price: 5, kind: 'daily' }
};

function apiError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function dbConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw apiError(503, 'Onlayn bron bazasi hali sozlanmagan.');
  return { url: url.replace(/\/+$/, ''), key };
}

async function supabase(path, { method = 'GET', body, prefer } = {}) {
  const { url, key } = dbConfig();
  const response = await fetch(`${url}/rest/v1/bookings${path}`, {
    method,
    headers: {
      apikey: key,
      ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!response.ok) {
    console.error('Supabase booking request failed:', response.status, text.slice(0, 500));
    if (response.status === 404) throw apiError(503, 'Supabase bazasida bronlar jadvali topilmadi. Yangilangan schema.sql faylini ishga tushiring.');
    if (response.status === 401 || response.status === 403) throw apiError(503, 'Supabase server kaliti yaroqsiz yoki ruxsati yetarli emas. Vercel sozlamalarini tekshiring.');
    throw apiError(503, 'Bron bazasiga ulanishda xatolik yuz berdi. Supabase sozlamalarini tekshiring.');
  }
  return data;
}

function rowToBooking(row) {
  return {
    id: row.id,
    createdAt: row.created_at,
    customerName: row.customer_name,
    phone: row.phone,
    carName: row.car_name,
    carYear: row.car_year,
    category: row.category,
    start: row.start_date,
    end: row.end_date,
    days: row.days,
    dailyPrice: Number(row.daily_price_usd),
    discountPercent: row.discount_percent,
    extras: Array.isArray(row.addons) ? row.addons.map(item => `${item.label}: $${item.total}`) : [],
    total: Number(row.total_usd),
    status: row.status
  };
}

function rentalDays(start, end) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end <= start) {
    throw apiError(400, 'Ijara sanalarini tekshiring.');
  }
  const first = Date.parse(`${start}T12:00:00Z`);
  const last = Date.parse(`${end}T12:00:00Z`);
  const days = Math.round((last - first) / 86400000);
  if (!Number.isInteger(days) || days < 1 || days > 180) throw apiError(400, 'Ijara muddati 1–180 kun bo‘lishi kerak.');
  const todayInTashkent = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
  if (start < todayInTashkent) throw apiError(400, 'Olib ketish sanasi bugun yoki undan keyin bo‘lishi kerak.');
  return days;
}

function cleanText(value, max) {
  return String(value ?? '').trim().replace(/[<>]/g, '').slice(0, max);
}

function normalizeFullName(value) {
  return cleanText(value, 100).normalize('NFKC').replace(/\s+/g, ' ');
}

function isFullName(value) {
  return value.length >= 5 && value.length <= 100 && /^[\p{L}\p{M}][\p{L}\p{M}.'\u02BB\u02BC\u2019-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}.'\u02BB\u02BC\u2019-]*)+$/u.test(value);
}

function normalizeUzPhone(value) {
  const raw = String(value ?? '').trim();
  if (!raw || !/^\+?[0-9\s().-]+$/.test(raw)) return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('998')) digits = digits.slice(3);
  return /^[1-9][0-9]{8}$/.test(digits) ? `+998${digits}` : '';
}

async function assertCarAvailable(carName, start, end, excludeId = '') {
  const idFilter = excludeId ? `&id=neq.${encodeURIComponent(excludeId)}` : '';
  const rows = await supabase(`?select=id&car_name=eq.${encodeURIComponent(carName)}&status=in.%28Yangi%2CTasdiqlandi%29&start_date=lt.${end}&end_date=gt.${start}${idFilter}&limit=1`);
  if (Array.isArray(rows) && rows.length) {
    throw apiError(409, 'Bu avtomobil tanlangan sanalarda bronlangan. Boshqa sanalarni tanlang.');
  }
}

async function createBooking(input) {
  const customerName = normalizeFullName(input.customerName);
  const phone = normalizeUzPhone(input.phone);
  const carName = cleanText(input.carName, 100);
  const category = cleanText(input.category, 40);
  const carYear = Number(input.carYear);
  const dailyPrice = Number(input.dailyPrice);
  const start = String(input.start ?? '');
  const end = String(input.end ?? '');
  const days = rentalDays(start, end);
  if (!isFullName(customerName) || !phone || !carName || !Number.isInteger(carYear) || !Number.isFinite(dailyPrice) || dailyPrice <= 0 || dailyPrice > 10000) {
    throw apiError(400, 'Ism-familiya va +998 telefon raqamini tekshiring.');
  }
  const addonKeys = Array.isArray(input.addons) ? [...new Set(input.addons)].filter(key => Object.hasOwn(ADDONS, key)) : [];
  const addons = addonKeys.map(key => {
    const option = ADDONS[key];
    return { key, label: option.label, total: option.price * (option.kind === 'daily' ? days : 1) };
  });
  await assertCarAvailable(carName, start, end);
  const discountPercent = days >= 7 ? 15 : days >= 3 ? 10 : 0;
  const base = dailyPrice * days;
  const total = Math.round(base * (1 - discountPercent / 100) + addons.reduce((sum, item) => sum + item.total, 0));
  const rows = await supabase('', {
    method: 'POST',
    prefer: 'return=representation',
    body: [{
      customer_name: customerName,
      phone,
      car_name: carName,
      car_year: carYear,
      category,
      start_date: start,
      end_date: end,
      days,
      daily_price_usd: dailyPrice,
      discount_percent: discountPercent,
      addons,
      total_usd: total,
      status: 'Yangi'
    }]
  });
  if (!Array.isArray(rows) || !rows[0]) throw apiError(502, 'Bron saqlangani tasdiqlanmadi.');
  return rowToBooking(rows[0]);
}

async function adminBookings({ method, body, cookie, query = {} }) {
  if (!isAdminSession(cookie)) throw apiError(401, 'Admin sifatida tizimga kiring.');
  if (method === 'GET') {
    const rows = await supabase('?select=*&order=created_at.desc&limit=500');
    return rows.map(rowToBooking);
  }
  if (method === 'PATCH') {
    const id = String(body.id ?? '');
    const status = String(body.status ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(id) || !['Yangi', 'Tasdiqlandi', 'Yakunlandi'].includes(status)) throw apiError(400, 'Bron holati noto‘g‘ri.');
    if (status === 'Yangi' || status === 'Tasdiqlandi') {
      const current = await supabase(`?select=car_name,start_date,end_date&id=eq.${encodeURIComponent(id)}&limit=1`);
      if (!Array.isArray(current) || !current[0]) throw apiError(404, 'Bron topilmadi.');
      await assertCarAvailable(current[0].car_name, current[0].start_date, current[0].end_date, id);
    }
    const rows = await supabase(`?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=representation', body: { status } });
    if (!Array.isArray(rows) || !rows[0]) throw apiError(404, 'Bron topilmadi.');
    return rowToBooking(rows[0]);
  }
  if (method === 'DELETE') {
    const clear = body.clear === true || query.clear === '1';
    const id = String(body.id ?? query.id ?? '');
    const filter = clear ? 'id=not.is.null' : `id=eq.${encodeURIComponent(id)}`;
    if (!clear && !/^[0-9a-f-]{36}$/i.test(id)) throw apiError(400, 'Bron raqami noto‘g‘ri.');
    await supabase(`?${filter}`, { method: 'DELETE', prefer: 'return=minimal' });
    return { deleted: true };
  }
  throw apiError(405, 'Bu amal qo‘llab-quvvatlanmaydi.');
}

module.exports = { createBooking, adminBookings, apiError };
