import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Produit } from '../../admin/catalogue.model';
import { CarteMeteoVue } from './carte-meteo';
import { couleur, interpoler } from './couches-meteo';
import { MeteoProduit, ajouterJours, joursSurPlace } from './meteo-produit';

const etape = (numeroJour: number, lieu: string) => ({ numeroJour, ordre: 1, lieu });
const circuit = { idProduit: 4, categorie: 'CIRCUIT', dureeJours: 3, datePrevue: '2026-12-30',
  etapes: [etape(1, 'El Jem'), etape(2, 'Douz'), etape(3, 'douz')] } as unknown as Produit;

const jour = (date: string) => ({ date, min: 5, max: 15, description: 'Couvert', icone: 'nuages', risquePluie: 0, pluie: 0, vent: 20,
  lever: `${date}T07:25`, coucher: `${date}T17:12` });
const heure = (date: string, temperature: number) => ({ heure: date, temperature, ressenti: 16, description: 'Pluie', icone: 'pluie', pluie: .4,
  risquePluie: 55, vent: 12.3, directionVent: 240, humidite: 52, nuages: 40, pression: 1013 });
const meteo = (lieu: string) => ({ lieu, latitude: 34, longitude: 10, temperature: 18, ressenti: 16, description: 'Ciel dégagé', icone: 'soleil',
  humidite: 40, vent: 12, heures: [heure('2026-12-29T23:00', 17.4), heure('2026-12-30T00:00', 15.2)],
  jours: Array.from({ length: 16 }, (_, i) => jour(ajouterJours('2026-12-22', i))) });

async function monter(reponse: unknown) {
  await TestBed.configureTestingModule({ imports: [MeteoProduit], providers: [provideHttpClient(), provideHttpClientTesting()] })
    .overrideComponent(MeteoProduit, { remove: { imports: [CarteMeteoVue] }, add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] } }).compileComponents();
  const fixture = TestBed.createComponent(MeteoProduit);
  fixture.componentRef.setInput('p', circuit);
  fixture.detectChanges();
  TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/produits/meteo?idProduit=4')).flush(reponse as object);
  await new Promise((fin) => setTimeout(fin)); // la réponse passe par une promesse
  fixture.detectChanges();
  return fixture;
}

describe('MeteoProduit', () => {
  it('place chaque ville sur ses jours du circuit', () => {
    expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
    expect(joursSurPlace(circuit, 'el jem')).toEqual(['2026-12-30']);
    expect(joursSurPlace(circuit, 'Douz')).toEqual(['2026-12-31', '2027-01-01']);
    expect(joursSurPlace({ ...circuit, datePrevue: undefined }, 'Douz')).toEqual([]);
  });

  it('détaille l’heure choisie', async () => {
    const fixture = await monter([meteo('El Jem')]);
    const detail = () => fixture.nativeElement.querySelector('.detail').textContent as string;
    expect(detail()).toContain('17,4 °C');
    expect(detail()).toContain('240° SO');
    fixture.componentInstance.avancer(1);
    fixture.detectChanges();
    expect(detail()).toContain('15,2 °C');
    expect(detail()).toContain('Demain 00:00');
    fixture.componentInstance.avancer(5);
    expect(fixture.componentInstance.rang()).toBe(1);
  });

  it('montre les jours à venir avec la visite, ou les jours passés', async () => {
    const m = (await monter([meteo('El Jem'), meteo('Douz')])).componentInstance;
    m.periode.set('7j');
    expect(m.jours().map((j) => j.date)[0]).toBe('2026-12-29');
    expect(m.jours().filter((j) => j.prevu).map((j) => j.date)).toEqual(['2026-12-30']);
    m.choisirVille('Douz');
    expect(m.jours().filter((j) => j.prevu).length).toBe(2);
    m.periode.set('passe');
    expect(m.jours().map((j) => j.date).at(-1)).toBe('2026-12-28');
    expect(m.jours().length).toBe(7);
  });

  it('n’affiche rien sans météo', async () => {
    expect((await monter([])).nativeElement.querySelector('section')).toBeNull();
  });

  it('interpole les valeurs et les couleurs de la carte', () => {
    expect(interpoler([0, 10, 20, 30], 2, 2, .5, .5)).toBe(15);
    expect(interpoler([0, 10, 20, 30], 2, 2, 1, 1)).toBe(30);
    expect(couleur([[0, 0, 0, 0, 0], [10, 200, 100, 50, 1]], 5)).toEqual([100, 50, 25, .5]);
    expect(couleur([[0, 1, 2, 3, 0], [10, 200, 100, 50, 1]], 99)).toEqual([200, 100, 50, 1]);
  });
});
