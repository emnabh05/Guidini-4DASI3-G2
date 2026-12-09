import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Session } from '../ms1-users/session';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('actualise le compteur par SSE, rattrape les messages après coupure et nettoie la session', async () => {
    const token = signal<string | null>('jeton-test');
    const controleurs: ReadableStreamDefaultController<Uint8Array>[] = [];
    const requetes: RequestInit[] = [];
    const fetchSse = vi.fn(async (_url: string, options: RequestInit) => {
      requetes.push(options);
      const body = new ReadableStream<Uint8Array>({
        start: (controleur) => controleurs.push(controleur),
      });
      return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
    });
    vi.stubGlobal('fetch', fetchSse);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Session, useValue: { token } }],
    });
    const etat = TestBed.inject(NotificationsService);
    const http = TestBed.inject(HttpTestingController);
    const invitation = {
      id: 'evt-1', titre: 'Nouvelle invitation', message: 'Mission 9', type: 'INVITATION_SENT',
      creeLe: '2026-12-09T10:00:00Z', lueLe: null,
    };
    const repondre = (liste: unknown[], total: number) => {
      http.expectOne('/api/notifications').flush(liste);
      http.expectOne('/api/notifications/unread-count').flush({ total });
    };

    TestBed.tick();
    repondre([], 0);
    await vi.waitFor(() => expect(fetchSse).toHaveBeenCalledTimes(1));
    expect(requetes[0].headers).toMatchObject({ Authorization: 'Bearer jeton-test' });
    repondre([], 0);

    controleurs[0].enqueue(new TextEncoder().encode(
      `event: notification\ndata: ${JSON.stringify(invitation)}\n\n`,
    ));
    await vi.waitFor(() => expect(etat.toast()?.titre).toBe(invitation.titre));
    repondre([invitation], 1);
    await vi.waitFor(() => expect(etat.nonLues()).toBe(1));

    controleurs[0].close();
    await vi.waitFor(() => expect(fetchSse).toHaveBeenCalledTimes(2), { timeout: 3500 });
    repondre([invitation, { ...invitation, id: 'evt-2' }], 2);
    await vi.waitFor(() => expect(etat.nonLues()).toBe(2));

    token.set(null);
    TestBed.tick();
    expect(requetes[1].signal?.aborted).toBe(true);
    expect(etat.liste()).toEqual([]);
    expect(etat.toast()).toBeNull();
    controleurs[1].close();
    http.verify();
  });
});
