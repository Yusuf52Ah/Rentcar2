'use strict';

const { publicCars } = require('../../lib/cars.cjs');

exports.handler = async event => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Method not allowed.' });
  try {
    const query = event.queryStringParameters || {};
    return json(200, await publicCars({ start: String(query.start || ''), end: String(query.end || '') }));
  }
  catch (error) { return json(error.status || 500, { error: error.status ? error.message : 'Avtoparkni yuklab bo‘lmadi.' }); }
};

function json(statusCode, body) {
  return { statusCode, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) };
}
