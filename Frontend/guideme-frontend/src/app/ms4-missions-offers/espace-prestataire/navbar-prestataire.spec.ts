import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { expect, it } from 'vitest';
import { Session } from '../../ms1-users/session';
import { NavbarPrestataire } from './navbar-prestataire';

it('ouvre la page profil de l’agence', () => {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), {provide: Session, useValue: {
      utilisateur: signal({id: 99, role: 'PRESTATAIRE'}), token: signal(null), photo: signal(null)
    }}]
  });
  const fixture = TestBed.createComponent(NavbarPrestataire);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('.user')!.click();
  fixture.detectChanges();
  expect(root.querySelector('.profil-l')?.getAttribute('href')).toBe('/prestataire/profil');
  expect(root.querySelector('dialog')).toBeNull();
});
