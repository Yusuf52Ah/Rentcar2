'use strict';

const { handleAuth } = require('../../lib/admin-auth.cjs');

exports.handler = async event => {
  let body = {};
  try { body = event.body ? JSON.parse(event.body) : {}; } catch { body = {}; }
  const result = handleAuth({
    method: event.httpMethod,
    body,
    cookie: event.headers.cookie || event.headers.Cookie || '',
    secure: (event.headers['x-forwarded-proto'] || event.headers['X-Forwarded-Proto']) === 'https'
  });
  return {
    statusCode: result.status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
      ...(result.cookie ? { 'Set-Cookie': result.cookie } : {})
    },
    body: JSON.stringify(result.body)
  };
};
