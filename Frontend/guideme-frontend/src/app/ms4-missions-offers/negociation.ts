import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DelaiInvitation } from './delai-invitation';
import { FormsModule } from '@angular/forms';
import { ActionTarif, ApiMs4, InvitationMs4 } from './api-ms4';

@Component({
  selector: 'app-negociation',
  imports: [FormsModule],
  templateUrl: './negociation.html',
  styleUrl: './negociation.scss',
})
export class Negociation {
  readonly invitation = input.required<InvitationMs4>();
  readonly agence = input(false);
  readonly actualiser = output<void>();
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly edition = signal(false);
  readonly retrait = signal(false);
  readonly horodatage = Date.parse;
  readonly dates = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  readonly actions = { PROPOSER: 'Proposition', ACCEPTER: 'Accord', REFUSER: 'Refus', RETIRER: 'Retrait' };
  readonly delai = inject(DelaiInvitation);
  readonly expiree = computed(() => this.delai.expiree(this.invitation()));
  readonly compteur = computed(() => {
    const i = this.invitation();
    const restant = this.delai.restant(i);
    if (!restant || !i.dateExpiration) return null;
    const debut = i.historique.at(-1)?.horodatage ?? i.notifieeLe;
    const total = Math.max(1, Date.parse(i.dateExpiration) - Date.parse(debut));
    const secondes = Math.ceil(restant / 1000);
    const texte = [Math.floor(secondes / 3600), Math.floor(secondes / 60) % 60, secondes % 60]
      .map(n => String(n).padStart(2, '0')).join(':');
    return { texte, pourcentage: Math.min(100, 100 * restant / total) };
  });
  readonly libelle = computed(() => {
    const i = this.invitation();
    const spontanee = i.origineInvitation === 'SPONTANEE';
    if (this.expiree()) return spontanee ? 'Candidature expirée' : 'Invitation expirée';
    if (i.mission.statut === 'ANNULEE') return 'Mission annulée';
    if (i.statut === 'REFUSEE') return 'Refusée';
    if (i.statut === 'RETIREE') return 'Candidature retirée';
    if (i.statut === 'RETENUE') return i.mission.statut === 'TERMINEE' ? 'Mission terminée' : 'Mission confirmée';
    if (i.statut === 'ANNULEE') return spontanee ? 'Candidature clôturée' : 'Invitation clôturée';
    if (i.statut === 'NON_RETENUE' || i.mission.statut !== 'OUVERTE') return 'Non retenu';
    if (i.statut === 'ACCEPTEE') return i.tarifFinal == null ? 'Réponse reçue' : 'Tarif accepté · sélection en attente';
    if (spontanee && i.statut === 'EN_NEGOCIATION' && i.attendAgence && i.historique.length === 1)
      return this.agence() ? 'Nouvelle candidature' : 'Candidature envoyée · en attente de réponse';
    return this.monTour() ? 'À vous de répondre' : 'En attente de réponse';
  });
  readonly monTour = computed(() => {
    const i = this.invitation();
    return !this.expiree() && i.mission.statut === 'OUVERTE' && ['EN_ATTENTE', 'EN_NEGOCIATION'].includes(i.statut)
      && i.attendAgence === this.agence();
  });
  private readonly api = inject(ApiMs4);
  montant: number | null = null;

  async envoyer(action: ActionTarif) {
    const i = this.invitation();
    if (this.envoi() || this.expiree()) return;
    const montant = action === 'PROPOSER' ? this.montant ?? undefined : undefined;
    this.envoi.set(true);
    this.erreur.set('');
    try {
      await this.api.negocier(i, action, montant);
      this.edition.set(false);
      this.retrait.set(false);
      this.montant = null;
      this.actualiser.emit();
    } catch (e) {
      const erreur = e as {status: number; error?: {detail?: string}};
      this.erreur.set(erreur.error?.detail || 'Impossible d’enregistrer la réponse.');
      if (erreur.status === 409) this.actualiser.emit();
    } finally {
      this.envoi.set(false);
    }
  }
}
