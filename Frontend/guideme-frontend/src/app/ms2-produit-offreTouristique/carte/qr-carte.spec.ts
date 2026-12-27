import { TestBed } from '@angular/core/testing';
import { lienTrajet } from './lien-trajet';
import { QrCarte } from './qr-carte';

describe('QR code de la carte', () => {
  const lire = (lien: string) => new URL(lien);

  it('ouvre un seul lieu par une recherche', () => {
    const u = lire(lienTrajet(['Kébili, Tunisie', 'Kébili, Tunisie']));
    expect(u.pathname).toBe('/maps/search/');
    expect(u.searchParams.get('query')).toBe('Kébili, Tunisie');
  });

  it('garde l’ordre des étapes et n’en envoie pas plus de 9 entre les deux bouts', () => {
    const u = lire(lienTrajet(['35.2,10.7', '33.8,10.1', '33.4,9.0']));
    expect(u.pathname).toBe('/maps/dir/');
    expect([u.searchParams.get('origin'), u.searchParams.get('waypoints'), u.searchParams.get('destination')]).toEqual(['35.2,10.7', '33.8,10.1', '33.4,9.0']);
    const long = lire(lienTrajet(Array.from({ length: 15 }, (_, i) => `lieu ${i}`)));
    expect(long.searchParams.get('waypoints')!.split('|')).toHaveLength(9);
    expect(long.searchParams.get('destination')).toBe('lieu 14');
  });

  it('n’affiche le QR code qu’après un clic', async () => {
    const f = TestBed.createComponent(QrCarte);
    f.componentRef.setInput('lien', lienTrajet(['Douz']));
    await f.whenStable();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('.qr')).toBeNull();
    el.querySelector('button')!.click();
    await f.whenStable();
    expect(el.querySelector('.qr a')!.getAttribute('href')).toContain('Douz');
    expect(el.querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
  });
});
