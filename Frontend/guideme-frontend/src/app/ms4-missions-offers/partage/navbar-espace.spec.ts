import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { expect, it } from 'vitest';
import { Session } from '../../ms1-users/session';
import { NavbarEspace } from './navbar-espace';
import { ClocheNotifications } from '../../ms7-complaints-notifications/cloche-notifications';
import { NO_ERRORS_SCHEMA } from '@angular/core';

it.each(['GUIDE', 'CHAUFFEUR'])('lie la page profil professionnelle pour %s', async role => {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), {provide: Session, useValue: {
      utilisateur: signal({id: 99, role}), photo: signal(null),
      identitePro: signal({nom:'Test', initiales:'T', metier:role})
    }}]
  }).overrideComponent(NavbarEspace, {
    remove: {imports:[ClocheNotifications]}, add: {schemas:[NO_ERRORS_SCHEMA]}
  });
  await TestBed.compileComponents();
  const fixture = TestBed.createComponent(NavbarEspace);
  fixture.componentRef.setInput('espace', 'professionnel');
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector('summary')!.click();
  expect(root.querySelector('.menu-compte a')?.getAttribute('href')).toBe('/professionnel/profil');
  expect(root.querySelector('dialog')).toBeNull();
});
