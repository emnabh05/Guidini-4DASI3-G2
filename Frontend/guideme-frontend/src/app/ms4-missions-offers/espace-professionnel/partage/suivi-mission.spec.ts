import { describe, expect, it } from 'vitest';
import { suivi } from './suivi-mission';
import type { InvitationMs4 } from '../../api-ms4';

describe('Mes missions', () => {
  const i = {statut:'RETENUE', tarifFinal:120.125,
    mission:{statut:'OUVERTE',dateDebut:'2027-01-10',dateFin:'2027-01-12',heureDebut:'09:00:00'}} as InvitationMs4;
  const date = Date.parse('2027-01-10T08:00:00Z');
  it('ne mélange pas une acceptation et un engagement ferme', () => {
    expect(suivi({...i,statut:'ACCEPTEE'}, date)).toBeNull();
    expect(suivi(i,date-1)?.statut).toBe('À venir');
    expect(suivi(i,date)).toMatchObject({statut:'En cours',jours:3,total:360.375});
    expect(suivi(i,Date.parse('2027-01-12T23:00:00Z'))?.statut).toBe('À clôturer');
    expect(suivi({...i,mission:{...i.mission,statut:'TERMINEE'}},date)?.statut).toBe('Terminée');
  });
  it('ne compte une annulation que si le professionnel était retenu', () => {
    const annulation: InvitationMs4 = {...i,statut:'ANNULEE',mission:{...i.mission,statut:'ANNULEE'}};
    expect(suivi(annulation,date)).toBeNull();
    expect(suivi({...annulation,selectionAnnulee:true},date)?.statut).toBe('Annulée');
  });
});
