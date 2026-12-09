const target = process.env.GUIDINI_GATEWAY_URL || 'http://localhost:8080';

module.exports = {
  '/api/auth/**': { target },
  '/api/notifications': { target },
  '/api/notifications/**': { target },
};
