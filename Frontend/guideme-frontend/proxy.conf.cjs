const target = process.env.GUIDINI_GATEWAY_URL || 'http://localhost:8080';

module.exports = {
  '/api/auth/**': { target },
  '/api/notifications': { target },
  '/api/notifications/**': { target },
  '/api/missions': { target },
  '/api/missions/**': { target },
  '/api/offres': { target },
  '/api/offres/**': { target },
  '/api/invitations': { target },
  '/api/invitations/**': { target },
  '/api/professionnels': { target },
  '/api/utilisateurs/*': { target },
  '/api/utilisateurs/*/profil-professionnel': { target },
  '/api/posts': { target },
  '/api/posts/**': { target },
  '/api/commentaires': { target },
  '/api/commentaires/**': { target },
};
