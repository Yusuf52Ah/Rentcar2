'use strict';

const { adminCars } = require('../../lib/cars.cjs');

exports.handler = async event => {
  let body = {};
  try { body = event.body ? JSON.parse(event.body) : {}; } catch { body = {}; }
  try {
    const result = await adminCars({ method: event.httpMethod, body, cookie: event.headers.cookie || event.headers.Cookie || '', query: event.queryStringParameters || {} });
    return json(200, result);
  } catch (error) {
    return json(error.status || 500, { error: error.status ? error.message : 'Avtomobilni saqlashda server xatosi.' });
  }
};

function json(statusCode, body) {
  return { statusCode, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) };
}
