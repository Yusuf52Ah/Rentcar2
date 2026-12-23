'use strict';

const crypto = require('node:crypto');

const COOKIE_NAME = 'rch_admin_session';
const SESSION_SECONDS = 12 * 60 * 60;

function safeEqual(left, right) {
  const a = crypto.createHash('sha256').update(String(left ?? '')).digest();
  const b = crypto.createHash('sha256').update(String(right ?? '')).digest();
  return crypto.timingSafeEqual(a, b);
}

function readCookie(header = '') {
  const item = String(header).split(';').map(part => part.trim()).find(part => part.startsWith(`${COOKIE_NAME}=`));
  if (!item) return '';
  try { return decodeURIComponent(item.slice(COOKIE_NAME.length + 1)); } catch { return ''; }
}

function sign(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function isValidSession(token, secret) {
  if (!token || !secret) return false;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return false;
  const expected = sign(payload, secret);
  if (!safeEqual(signature, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number.isFinite(data.exp) && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function makeCookie(value, maxAge, secure) {
  return `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function handleAuth({ method, body, cookie, secure }) {
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!password || !secret || secret.length < 32) {
    return { status: 503, body: { error: 'Admin auth is not configured.' } };
  }

  if (method === 'GET') {
    return isValidSession(readCookie(cookie), secret)
      ? { status: 200, body: { authenticated: true } }
      : { status: 401, body: { authenticated: false } };
  }

  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed.' } };

  if (body?.action === 'logout') {
    return { status: 200, body: { authenticated: false }, cookie: makeCookie('', 0, secure) };
  }

  if (body?.action !== 'login' || !safeEqual(body.password, password)) {
    return { status: 401, body: { error: 'Invalid credentials.' } };
  }

  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS, nonce: crypto.randomBytes(16).toString('base64url') })).toString('base64url');
  const token = `${payload}.${sign(payload, secret)}`;
  return {
    status: 200,
    body: { authenticated: true },
    cookie: makeCookie(token, SESSION_SECONDS, secure)
  };
}

function isAdminSession(cookie) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return Boolean(process.env.ADMIN_PASSWORD && secret && secret.length >= 32 && isValidSession(readCookie(cookie), secret));
}

module.exports = { handleAuth, isAdminSession };
