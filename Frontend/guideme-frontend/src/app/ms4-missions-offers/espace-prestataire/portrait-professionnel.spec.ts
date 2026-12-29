import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { PortraitProfessionnel } from './portrait-professionnel';

it('affiche les initiales sans portrait ou si la photo ne charge pas', () => {
  const fixture = TestBed.createComponent(PortraitProfessionnel);
  const root: HTMLElement = fixture.nativeElement;
  const profil = { prenom: 'Lina', nom: 'Saïdi' };
  fixture.componentRef.setInput('profil', profil);
  fixture.detectChanges();
  expect(root.textContent?.trim()).toBe('LS');
  const photo = 'data:image/png;base64,AAAA';
  fixture.componentRef.setInput('profil', { ...profil, photo });
  fixture.detectChanges();
  const image = root.querySelector('img')!;
  expect(image.src).toBe(photo);
  expect(image.alt).toBe('Lina Saïdi');
  image.dispatchEvent(new Event('error'));
  fixture.detectChanges();
  expect(root.textContent?.trim()).toBe('LS');
});
