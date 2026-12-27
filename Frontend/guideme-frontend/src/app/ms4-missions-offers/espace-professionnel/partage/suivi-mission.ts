import type { InvitationMs4 } from '../../api-ms4';

const tunis = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'Africa/Tunis', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
});

export function suivi(i: InvitationMs4, maintenant: number) {
  const m = i.mission;
  const annulee = m.statut === 'ANNULEE';
  if (i.statut !== 'RETENUE' && !(annulee && i.statut === 'ANNULEE' && (i.selectionAnnulee || i.retenueLe))) return null;
  const instant = tunis.format(maintenant);
  const debut = m.dateDebut + ' ' + m.heureDebut.slice(0,8);
  const statut = annulee ? 'Annulée' : m.statut === 'TERMINEE' ? 'Terminée'
    : instant < debut ? 'À venir' : instant.slice(0,10) > m.dateFin ? 'À clôturer' : 'En cours';
  const jours = 1 + (Date.parse(m.dateFin)-Date.parse(m.dateDebut))/86400000;
  const tarif = i.tarifFinal ?? i.tarifPropose;
  return {statut,jours,tarif,total:tarif == null ? null : Math.round(tarif*1000)*jours/1000};
}
