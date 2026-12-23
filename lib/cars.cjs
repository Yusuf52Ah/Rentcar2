'use strict';

const crypto = require('node:crypto');
const { isAdminSession } = require('./admin-auth.cjs');

const BUCKET = 'rentcar-cars';
const CATEGORIES = new Set(['Ekonom', 'Komfort', 'Biznes', 'SUV / Krossover', 'Premium']);
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function apiError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw apiError(503, 'Avtopark bazasi sozlanmagan.');
  return { url: url.replace(/\/+$/, ''), key };
}

function headers(key, extra = {}) {
  return {
    apikey: key,
    ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
    ...extra
  };
}

async function requestCars(path, { method = 'GET', body, prefer } = {}) {
  const { url, key } = config();
  const response = await fetch(`${url}/rest/v1/cars${path}`, {
    method,
    headers: headers(key, {
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {})
    }),
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!response.ok) {
    console.error('Supabase car request failed:', response.status, text.slice(0, 500));
    if (response.status === 404) throw apiError(503, 'Supabase bazasida cars jadvali topilmadi. Yangilangan schema.sql faylini ishga tushiring.');
    if (response.status === 401 || response.status === 403) throw apiError(503, 'Supabase server kaliti yaroqsiz yoki ruxsati yetarli emas. Vercel sozlamalarini tekshiring.');
    throw apiError(503, 'Avtopark bazasiga ulanishda xatolik yuz berdi. Supabase sozlamalarini tekshiring.');
  }
  return data;
}

async function requestBookings(path) {
  const { url, key } = config();
  const response = await fetch(`${url}/rest/v1/bookings${path}`, {
    headers: headers(key, { 'Content-Type': 'application/json' })
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!response.ok) {
    console.error('Supabase availability request failed:', response.status, text.slice(0, 500));
    throw apiError(503, 'Bron holatini tekshirishda xatolik. Supabase sozlamalarini tekshiring.');
  }
  return data;
}

function rowToCar(row) {
  return {
    id: row.id,
    name: row.name,
    year: row.year,
    category: row.category,
    transmission: row.transmission,
    fuel: row.fuel,
    seats: row.seats,
    price: Number(row.daily_price_usd),
    tag: row.tag,
    image: row.image_url,
    active: row.active
  };
}

async function uploadImage(dataUrl) {
  const match = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw apiError(400, "Rasm JPEG, PNG yoki WebP formatida bo'lishi kerak.");
  const mime = match[1];
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 3 * 1024 * 1024) throw apiError(413, 'Rasm hajmi 3 MB dan oshmasin.');
  const { url, key } = config();
  const filePath = `${crypto.randomUUID()}.${IMAGE_TYPES[mime]}`;
  const response = await fetch(`${url}/storage/v1/object/${BUCKET}/${filePath}`, {
    method: 'POST',
    headers: headers(key, { 'Content-Type': mime, 'Cache-Control': '31536000', 'x-upsert': 'false' }),
    body: bytes
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error('Supabase car image upload failed:', response.status, detail.slice(0, 500));
    throw apiError(502, "Rasm yuklanmadi. Supabase Storage sozlamasini tekshiring.");
  }
  return `${url}/storage/v1/object/public/${BUCKET}/${filePath}`;
}

function validateCar(input) {
  const car = {
    name: String(input.name || '').trim().slice(0, 100),
    year: Number(input.year),
    category: String(input.category || ''),
    transmission: String(input.transmission || 'Avtomat').slice(0, 30),
    fuel: String(input.fuel || 'Benzin').slice(0, 30),
    seats: Number(input.seats || 5),
    price: Number(input.price),
    tag: String(input.tag || 'Yangi').trim().slice(0, 40),
    image: String(input.image || '').trim().slice(0, 2000)
  };
  if (car.name.length < 2 || !Number.isInteger(car.year) || car.year < 2000 || car.year > 2035 ||
      !CATEGORIES.has(car.category) || !Number.isInteger(car.seats) || car.seats < 2 || car.seats > 12 ||
      !Number.isFinite(car.price) || car.price <= 0 || car.price > 10000) {
    throw apiError(400, "Avtomobil malumotlarini tekshiring.");
  }
  if (input.imageDataUrl) return car;
  if (!car.image || !(car.image.startsWith('/assets/') || /^https:\/\//i.test(car.image))) {
    throw apiError(400, 'Avtomobil rasmini fayldan tanlang yoki HTTPS rasm manzilini kiriting.');
  }
  return car;
}

async function publicCars({ start = '', end = '' } = {}) {
  const rows = await requestCars('?select=*&active=eq.true&order=created_at.asc');
  const cars = Array.isArray(rows) ? rows.map(rowToCar) : [];
  if (!start && !end) return cars.map(car => ({ ...car, available: true }));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end <= start) {
    throw apiError(400, 'Mavjudlikni tekshirish uchun ijara sanalarini tanlang.');
  }
  const bookings = await requestBookings(`?select=car_name&status=in.%28Yangi%2CTasdiqlandi%29&start_date=lt.${end}&end_date=gt.${start}`);
  const bookedNames = new Set(Array.isArray(bookings) ? bookings.map(booking => booking.car_name) : []);
  return cars.map(car => ({ ...car, available: !bookedNames.has(car.name) }));
}

async function adminCars({ method, body = {}, query = {}, cookie = '' }) {
  if (!isAdminSession(cookie)) throw apiError(401, 'Admin sifatida tizimga kiring.');
  if (method === 'GET') {
    const rows = await requestCars('?select=*&order=created_at.asc');
    return Array.isArray(rows) ? rows.map(rowToCar) : [];
  }
  if (method === 'POST') {
    const car = validateCar(body);
    const image = body.imageDataUrl ? await uploadImage(body.imageDataUrl) : car.image;
    const rows = await requestCars('?select=*', {
      method: 'POST', prefer: 'return=representation',
      body: [{
        id: `car-${crypto.randomUUID()}`,
        name: car.name,
        year: car.year,
        category: car.category,
        transmission: car.transmission,
        fuel: car.fuel,
        seats: car.seats,
        daily_price_usd: car.price,
        tag: car.tag,
        image_url: image,
        active: true
      }]
    });
    if (!Array.isArray(rows) || !rows[0]) throw apiError(502, 'Avtomobil bazaga saqlanmadi.');
    return rowToCar(rows[0]);
  }
  const id = String(body.id ?? query.id ?? '').trim();
  if (!id || id.length > 100) throw apiError(400, "Avtomobil ID si noto'g'ri.");
  if (method === 'PATCH') {
    const update = {};
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price <= 0 || price > 10000) throw apiError(400, 'Kunlik narxni tekshiring.');
      update.daily_price_usd = price;
    }
    if (body.active !== undefined) update.active = Boolean(body.active);
    if (!Object.keys(update).length) throw apiError(400, 'Yangilanadigan qiymat topilmadi.');
    const rows = await requestCars(`?id=eq.${encodeURIComponent(id)}&select=*`, {
      method: 'PATCH', prefer: 'return=representation', body: update
    });
    if (!Array.isArray(rows) || !rows[0]) throw apiError(404, 'Avtomobil topilmadi.');
    return rowToCar(rows[0]);
  }
  if (method === 'DELETE') {
    await requestCars(`?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', prefer: 'return=minimal' });
    return { deleted: true };
  }
  throw apiError(405, "Bu amal mavjud emas.");
}

module.exports = { publicCars, adminCars };
