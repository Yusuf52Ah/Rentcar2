'use strict';

const { handleAuth } = require('../lib/admin-auth.cjs');

module.exports = function adminAuth(req, res) {
  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const result = handleAuth({
    method: req.method,
    body,
    cookie: req.headers.cookie || '',
    secure: req.headers['x-forwarded-proto'] === 'https'
  });
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (result.cookie) res.setHeader('Set-Cookie', result.cookie);
  res.status(result.status).json(result.body);
};
