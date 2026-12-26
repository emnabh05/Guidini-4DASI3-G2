import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { Session } from '../../../ms1-users/session';
import { ApiMs4 } from '../../api-ms4';
import { MissionsEtat } from '../partage/missions-etat';
import { OffresEtat } from './offres-etat';
import { OffresProfessionnelles } from './offres-professionnelles';

describe('Mes offres et mon véhicule', () => {
  async function afficher(role:string) {
    TestBed.configureTestingModule({providers:[
      {provide:Session,useValue:{utilisateur:signal({id:9,role})}},
      {provide:OffresEtat,useValue:{offres:signal([]),publiees:signal([]),erreur:signal('')}},
      {provide:MissionsEtat,useValue:{invitations:signal([])}},
      {provide:ApiMs4,useValue:{absences:async()=>[],monVehicule:async()=>null}}
    ]});
    const vue = TestBed.createComponent(OffresProfessionnelles);
    vue.detectChanges();
    await vue.whenStable();
    vue.detectChanges();
    return vue;
  }
  it('permet au chauffeur de créer une fiche et de voir son état',async()=>{
    const vue = await afficher('CHAUFFEUR');
    expect(vue.componentInstance.formulaire.type).toBe('Chauffeur');
    expect(vue.nativeElement.textContent).toContain('Ajouter mon véhicule');
    vue.componentInstance.vehicule.set({marque:'Ford',modele:'Transit',type:'Minibus',places:12,
      climatisation:true,bagages:8,disponible:false,photo:null});
    vue.detectChanges();
    expect(vue.nativeElement.textContent).toContain('Ford Transit');
    expect(vue.nativeElement.textContent).toContain('Véhicule indisponible');
  });
  it('ne propose aucun véhicule au guide',async()=>{
    const vue = await afficher('GUIDE');
    expect(vue.nativeElement.querySelector('app-mon-vehicule')).toBeNull();
    expect(vue.componentInstance.formulaire.type).toBe('Guide touristique');
  });
});
