import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { Session } from '../ms1-users/session';
import { Messagerie } from './messagerie';
import { MessagerieService, MessageVue, fichierStream } from './messagerie.service';

const message = (id: string, deMoi: boolean, texte: string, minute: number): MessageVue => ({
  id, deMoi, texte, auteur: deMoi ? 'Moi' : 'Agence', images: [], voix: null, appel: null,
  date: new Date(2026, 11, 25, 10, minute).getTime(),
});

async function monter(envoyerTexte = vi.fn().mockResolvedValue(true)) {
  const etat = {
    fenetreVisible: signal(true), nonLus: signal(2), etat: signal('pret'), erreur: signal(''), horsLigne: signal(false),
    envoi: signal(false), ouverte: signal('direct-1-2'), appel: signal(null), imageDistante: signal(null), imageLocale: signal(null), conversations: signal([]), plusAnciens: signal(false),
    courante: signal({ id: 'direct-1-2', nom: 'Agence', role: 'PRESTATAIRE', enLigne: true, nonLus: 0, apercu: '', date: 0, saisie: false, coche: null, muette: false }),
    messages: signal([message('a', false, 'Bonjour', 0), message('b', false, 'Ça va ?', 1), message('c', true, '👍', 2)]),
    vuLe: signal(new Date(2026, 11, 25, 10, 3).getTime()),
    connecter: vi.fn(), deconnecter: vi.fn(), marquerLu: vi.fn(), saisie: vi.fn(), envoyerTexte,
  };
  Element.prototype.scrollTo ??= () => undefined;
  await TestBed.configureTestingModule({
    imports: [Messagerie],
    providers: [provideRouter([]), provideHttpClient(), { provide: MessagerieService, useValue: etat },
      { provide: Session, useValue: { utilisateur: signal({ id: 1, role: 'TOURISTE' }) } }],
  }).compileComponents();
  const fixture = TestBed.createComponent(Messagerie);
  fixture.detectChanges();
  return { fixture, etat, page: fixture.nativeElement as HTMLElement };
}

describe('Messagerie', () => {
  it('regroupe les messages, agrandit les emojis et coche les messages vus', async () => {
    const { page, etat } = await monter();
    expect(etat.connecter).toHaveBeenCalledOnce();
    expect(page.querySelectorAll('.auteur').length).toBe(1);
    expect(page.querySelectorAll('.bulle.grand').length).toBe(1);
    expect(page.querySelector('.moi .coche.vu')?.getAttribute('title')).toBe('Vu à 10:03');
  });

  it('rend le texte à l’utilisateur si l’envoi échoue', async () => {
    const { fixture, etat } = await monter(vi.fn().mockResolvedValue(false));
    fixture.componentInstance.texte.set('Bonjour');
    await fixture.componentInstance.envoyer();
    expect(etat.envoyerTexte).toHaveBeenCalledWith('Bonjour');
    expect(fixture.componentInstance.texte()).toBe('Bonjour');
  });

  it('n’affiche que les fichiers déposés chez Stream', () => {
    expect(fichierStream('https://us-east4.gcp.stream-io-cdn.com/1/a.png')).toBe(true);
    for (const url of ['https://exemple.com/a.png', 'https://stream-io-cdn.com.exemple.com/a', 'javascript:alert(1)', undefined]) {
      expect(fichierStream(url)).toBe(false);
    }
  });
});
