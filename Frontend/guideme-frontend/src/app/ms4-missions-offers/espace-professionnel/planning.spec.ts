import { describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ApiMs4 } from '../api-ms4';
import { MissionsEtat } from './partage/missions-etat';
import { Planning, decaler, joursOccupes } from './planning';
describe('Planning à la journée', () => {
  it('compte une seule fois les jours communs et limite les jours à la vue', () => {
    expect(joursOccupes('2027-01-01','2027-02-01',[
      {debut:'2026-12-29',fin:'2027-01-02'},{debut:'2027-01-02',fin:'2027-01-03'},
      {debut:'2027-01-31',fin:'2027-02-03'}])).toBe(4);
  });
  it('convertit le dernier jour inclus pour FullCalendar', () => {
    expect(decaler('2028-02-29',1)).toBe('2028-03-01');
    expect(decaler('2027-01-01',-1)).toBe('2026-12-31');
  });
});

it('affiche le calendrier et une absence sur deux jours inclus', async () => {
  TestBed.configureTestingModule({providers:[
    {provide:ApiMs4,useValue:{absences:async()=>[],offres:async()=>[]}},
    {provide:MissionsEtat,useValue:{invitations:signal([])}},
  ]});
  const fixture = TestBed.createComponent(Planning);
  fixture.detectChanges();
  await fixture.whenStable();
  const page = fixture.componentInstance;
  const debut = page.periode().debut;
  expect(debut).toBeTruthy();
  page.absences.set([{id:1,debut,fin:decaler(debut,1),motif:'Congé'}]);
  fixture.detectChanges();
  expect(page.bilan().absents).toBe(2);
  expect(fixture.nativeElement.querySelector('.fc')).toBeTruthy();
  expect(fixture.nativeElement.textContent).toContain('Congé');
});
