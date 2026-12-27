import { Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval, map } from 'rxjs';
import type { InvitationMs4 } from './api-ms4';

@Injectable({ providedIn: 'root' })
export class DelaiInvitation {
  // Une seule horloge pour toutes les cartes. Recalcul absolu après mise en veille.
  readonly maintenant = toSignal(interval(1000).pipe(map(() => Date.now())), { initialValue: Date.now() });

  restant(i: InvitationMs4) {
    if (!i.dateExpiration || i.mission.statut !== 'OUVERTE' ||
        (i.statut !== 'EN_ATTENTE' && i.statut !== 'EN_NEGOCIATION')) return null;
    return Math.max(0, Date.parse(i.dateExpiration) - this.maintenant());
  }

  expiree(i: InvitationMs4) {
    return i.statut === 'EXPIREE' || this.restant(i) === 0;
  }
}
