/** Ce que le voyageur demande à l'assistant. Des règles simples : une action n'est jamais lancée par le modèle. */
export function veutReclamer(message: string) {
  return /r[ée]clam|plainte|me plaindre|signaler|probl[èe]me|rembours/i.test(message);
}

export function veutReserver(message: string) {
  return /r[ée]serv/i.test(message);
}

/** « pour 3 personnes », « 2 places » ; 1 par défaut. */
export function nombreDemande(message: string) {
  const n = Number(/(?:pour\s+(\d{1,2})\b|\b(\d{1,2})\s*(?:personnes?|places?|adultes?))/i.exec(message)?.slice(1).find(Boolean) ?? 1);
  return Math.min(Math.max(n, 1), 10);
}

export function categorieReclamation(message: string) {
  if (/pai?ement|pay[ée]|d[ée]bit|carte|rembours/i.test(message)) return 'PAIEMENT';
  if (/r[ée]serv/i.test(message)) return 'RESERVATION';
  if (/offre/i.test(message)) return 'OFFRE';
  if (/activit|circuit|guide|balade|sortie/i.test(message)) return 'PRODUIT';
  if (/compte|connexion|mot de passe|profil/i.test(message)) return 'COMPTE';
  return 'AUTRE';
}
