import { DatePipe, DecimalPipe } from '@angular/common';
import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, ViewChild } from '@angular/core';
import { PaiementResponse, ReservationResponse } from './reservations-api';

@Component({
  selector: 'app-confirmation-celebration',
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  templateUrl: './confirmation-celebration.html',
  styleUrl: './confirmation-celebration.scss',
})
export class ConfirmationCelebrationComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) reservation!: ReservationResponse;
  @Input({ required: true }) paiement!: PaiementResponse;
  @Input() qrCode = '';
  @Input() experience = 'Votre expérience Guidini';
  @Output() fermer = new EventEmitter<void>();
  @Output() voirBillet = new EventEmitter<void>();
  @Output() telechargerRecu = new EventEmitter<void>();

  @ViewChild('boutonFermer') private boutonFermer?: ElementRef<HTMLButtonElement>;
  private elementAvantOuverture: HTMLElement | null = null;
  private vibrationProgrammee?: number;

  readonly dateDuJour = new Date();
  readonly eclaboussures = Array.from({ length: 14 }, (_, index) => ({
    id: index,
    dx: Math.round(Math.cos((index * 25.7 + (index % 3) * 5) * Math.PI / 180) * (34 + ((index * 19) % 37))),
    dy: Math.round(Math.sin((index * 25.7 + (index % 3) * 5) * Math.PI / 180) * (34 + ((index * 19) % 37))),
    delai: (index % 4) * 16,
    taille: 5 + ((index * 7) % 6),
  }));

  ngAfterViewInit() {
    this.elementAvantOuverture = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.boutonFermer?.nativeElement.focus();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'vibrate' in navigator) {
      this.vibrationProgrammee = window.setTimeout(() => navigator.vibrate?.(40), 1250);
    }
  }

  get libelleTampon(): string {
    if (this.paiement.mode === 'ESPECES') return 'À RÉGLER SUR PLACE';
    if (this.paiement.acompte20) return 'ACOMPTE VERSÉ';
    return 'CONFIRMÉ';
  }

  get couleurTampon(): string {
    if (this.paiement.mode === 'ESPECES') return '#1e3a8a';
    if (this.paiement.acompte20) return '#f59e0b';
    return '#f97316';
  }

  get resteAPayer(): number {
    return Math.max(0, this.reservation.montantTotal - Math.max(0, this.paiement.montant - this.paiement.montantDon));
  }

  fermerDialogue() { this.fermer.emit(); }

  @HostListener('document:keydown', ['$event'])
  gererClavier(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.fermerDialogue();
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = (event.target as HTMLElement | null)?.closest('[role="dialog"]');
    if (!dialog) return;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
    if (!controls.length) return;
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  ngOnDestroy() {
    if (this.vibrationProgrammee !== undefined) window.clearTimeout(this.vibrationProgrammee);
    this.elementAvantOuverture?.focus();
  }
}
