import { describe, expect, it } from 'vitest';
import { OffreMs4, ProfilHub } from '../api-ms4';
import { cle, filtrer, initial } from './professional-hub';

describe('Professional Hub', () => {
  const profil: ProfilHub = {idUtilisateur:1, nom:'Test', prenom:'A', langues:'Arabe, Français',
    description:null, disponibilite:'DISPONIBLE', typeProfessionnel:'GUIDE', experienceAns:3};
  const offre: OffreMs4 = {id:3, prestataireId:1, typePrestation:'GUIDE', services:'Visite',
    localisation:'Aïn Draham', langue:'Français', tarifPropose:100, statut:'PUBLIEE',
    disponibleDu:'2027-01-01', disponibleAu:'2027-01-10', message:null};
  it('regroupe les offres sur une fiche et accepte les bornes incluses', () => {
    const lignes = filtrer([profil], [offre, {...offre,id:4}], {...initial, langue:'Arabe',
      recherche:'test ain', date:'2027-01-10', min:100, max:100});
    expect(lignes).toHaveLength(1);
    expect(lignes[0].liste).toHaveLength(2);
    expect(cle(offre.localisation)).toBe('aindraham');
  });
  it('ne présente aucune offre hors annuaire, retirée ou de métier incompatible', () => {
    expect(filtrer([], [offre], initial)).toEqual([]);
    expect(filtrer([profil], [{...offre,statut:'RETIREE'}, {...offre,typePrestation:'CHAUFFEUR'}], initial)[0].liste).toEqual([]);
  });
  it('combine les critères sur une même offre', () => {
    for (const filtre of [{ville:'Tunis'}, {date:'2027-01-11'}, {max:99}, {type:'CHAUFFEUR'}, {langue:'Italien'}]) {
      expect(filtrer([profil], [offre], {...initial,...filtre})).toEqual([]);
    }
    expect(filtrer([profil], [offre,{...offre,localisation:'Tunis',tarifPropose:200}], {...initial,ville:'Tunis',max:100})).toEqual([]);
  });
});
