import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { NotificationsOverlay } from './notifications-overlay';
import { NotificationsService } from './notifications.service';

describe('NotificationsOverlay', () => {
  it('ferme le pop-up sans lire la notification', async () => {
    const etat = {
      toast: signal<{ titre: string; message: string } | null>({ titre: 'Invitation', message: 'Mission 12' }),
      panneau: signal(false),
      nonLues: signal(1),
      lire: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [NotificationsOverlay],
      providers: [provideRouter([]), { provide: NotificationsService, useValue: etat }],
    }).compileComponents();
    const fixture = TestBed.createComponent(NotificationsOverlay);
    fixture.detectChanges();

    const fermer: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Fermer l’alerte"]');
    fermer.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Mission 12');
    expect(etat.nonLues()).toBe(1);
    expect(etat.lire).not.toHaveBeenCalled();
  });
});
