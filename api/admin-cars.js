'use strict';

const { adminCars } = require('../lib/cars.cjs');

module.exports = async function privateCars(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    let body = req.body || {};
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    const result = await adminCars({ method: req.method, body, cookie: req.headers.cookie || '', query: req.query || {} });
    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.status ? error.message : 'Avtomobilni saqlashda server xatosi.' });
  }
};
