'use strict';

const { createBooking } = require('../lib/bookings.cjs');

module.exports = async function publicBookings(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    let body = req.body || {};
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    const booking = await createBooking(body);
    return res.status(201).json(booking);
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.status ? error.message : 'Serverda xatolik yuz berdi.' });
  }
};
