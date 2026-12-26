import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DetailReclamation } from './detail-reclamation';
import { ActionAdmin, messageErreur } from './reclamations.service';

/** Administrateur : la même fiche que le touriste (contenu, pièces, historique), avec les actions de traitement. */
@Component({
  selector: 'app-admin-reclamation',
  imports: [RouterLink, DatePipe, FormsModule],
  templateUrl: './admin-reclamation.html',
  styleUrl: './reclamations.scss',
})
export class AdminReclamation extends DetailReclamation {
  reponse = '';
  succes = '';

  agir(action: ActionAdmin) {
    if (this.envoi()) return;
    const texte = this.reponse.trim();
    this.erreur.set('');
    this.succes = '';
    if ((action === 'repondre' || action === 'rejeter') && texte.length < 2) {
      this.erreur.set(action === 'rejeter' ? 'Indiquez le motif du rejet.' : 'Écrivez votre réponse.');
      return;
    }
    this.envoi.set(true);
    this.api.traiter(this.id, action, texte).subscribe({
      next: () => {
        this.reponse = '';
        this.succes = "Enregistré. L'auteur est notifié.";
        this.envoi.set(false);
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.envoi.set(false);
        this.erreur.set(messageErreur(e));
        // La réclamation a changé entre-temps (annulée par l'auteur, par exemple).
        if (e.status === 409) this.api.detail(this.id).subscribe((r) => this.reclamation.set(r));
      },
    });
  }
}
