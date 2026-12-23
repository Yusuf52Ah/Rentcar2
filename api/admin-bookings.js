'use strict';

const { adminBookings } = require('../lib/bookings.cjs');

module.exports = async function privateBookings(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    let body = req.body || {};
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    const result = await adminBookings({ method: req.method, body, cookie: req.headers.cookie || '', query: req.query || {} });
    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.status ? error.message : 'Serverda xatolik yuz berdi.' });
  }
};
