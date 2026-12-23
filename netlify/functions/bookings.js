'use strict';

const { createBooking } = require('../../lib/bookings.cjs');

exports.handler = async event => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed.' });
  let body = {};
  try { body = event.body ? JSON.parse(event.body) : {}; } catch { body = {}; }
  try {
    const booking = await createBooking(body);
    return json(201, booking);
  } catch (error) {
    return json(error.status || 500, { error: error.status ? error.message : 'Serverda xatolik yuz berdi.' });
  }
};

function json(statusCode, body) {
  return { statusCode, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) };
}
