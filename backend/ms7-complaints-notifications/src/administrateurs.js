/**
 * Administrateurs à notifier pour les événements adressés au rôle ADMIN (soumissions de MS2).
 * MS1 ne liste les utilisateurs qu'à un administrateur authentifié : MS7 ne se fait pas passer pour l'un d'eux
 * et lit donc une configuration explicite, MS7_ADMIN_IDS (ex. "2,9" : ids MS1 des administrateurs).
 */
export function idsAdministrateursConfigures(valeur) {
  return [...new Set(String(valeur ?? '').split(',').map((id) => Number(id.trim()))
    .filter((id) => Number.isSafeInteger(id) && id > 0))];
}

export function creerAnnuaireAdministrateurs(ids = []) {
  return { async lister() { return ids; } };
}
