import { Component, computed, input, output } from '@angular/core';
import { EtapeCircuit } from '../../admin/catalogue.model';
import { couleurJour, dureeEtape, iconeEtape, minutesLabel, titreEtape } from '../../programme/programme';

/** Programme d'un circuit, jour par jour, avec le rythme de chaque journée. Les numéros sont ceux de la carte. */
@Component({
  selector: 'app-programme-circuit',
  templateUrl: './programme-circuit.html',
  styleUrl: './programme-circuit.scss',
})
export class ProgrammeCircuit {
  /** Étapes déjà triées dans l'ordre du programme. */
  readonly etapes = input.required<EtapeCircuit[]>();
  readonly titres = input<string[]>([]);
  readonly choisi = input<number | null>(null);
  readonly choisir = output<number>();

  readonly titre = titreEtape;
  readonly icone = iconeEtape;
  readonly minutesLabel = minutesLabel;

  /** Sans aucun point placé, la carte cherche le lieu par son nom ; sinon seules les étapes placées s'y trouvent. */
  readonly parNom = computed(() => this.etapes().every((e) => e.latitude == null));

  readonly jours = computed(() => {
    const lignes = this.etapes().map((e, rang) => ({ e, rang, duree: dureeEtape(e) }));
    return [...new Set(lignes.map((l) => l.e.numeroJour))].map((jour) => {
      const duJour = lignes.filter((l) => l.e.numeroJour === jour);
      return { jour, couleur: couleurJour(jour), titre: this.titres()[jour - 1]?.trim(), lignes: duJour, total: duJour.reduce((s, l) => s + l.duree, 0), forts: duJour.some((l) => l.e.tempsFort) };
    });
  });
}
