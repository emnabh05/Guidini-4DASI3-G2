import { Component, computed, input } from '@angular/core';
import { Produit } from '../../admin/catalogue.model';
import { enZones, zonesArrets } from '../../carte/zones';
import { CarteLieux, PointCarte, lienItineraire } from '../../carte/carte-lieux';
import { QrCarte } from '../../carte/qr-carte';

/** Points du départ : les arrêts numérotés, ou le lieu de rendez-vous. */
function pointsDepart(p: Produit): PointCarte[] {
  if (p.typeDepart === 'RENDEZ_VOUS') {
    return p.latitude == null || p.longitude == null ? [] : [{ latitude: p.latitude, longitude: p.longitude, titre: p.pointRendezVous || 'Lieu de rendez-vous' }];
  }
  if (p.typeDepart !== 'PRISE_EN_CHARGE' || p.modePriseEnCharge !== 'ARRETS') return [];
  return p.arrets.flatMap((a, i) => a.latitude == null || a.longitude == null ? []
    : [{ latitude: a.latitude, longitude: a.longitude, titre: a.nom, sousTitre: a.heure ? `Passage à ${a.heure}` : '', numero: i + 1 }]);
}

const zoneDepart = (p: Produit) => (p.typeDepart !== 'PRISE_EN_CHARGE' ? [] : p.modePriseEnCharge === 'ZONE' ? p.zone : zonesArrets(p.arrets));

/** Vrai si le départ a de quoi remplir sa carte. */
export const departSurCarte = (p: Produit) => pointsDepart(p).length > 0 || zoneDepart(p).length > 2;

/** Départ vu par le client : rendez-vous, arrêts avec leurs heures, ou zone de prise en charge. */
@Component({
  selector: 'app-depart-infos',
  imports: [CarteLieux, QrCarte],
  templateUrl: './depart-infos.html',
  styleUrl: './depart-infos.scss',
})
export class DepartInfos {
  readonly p = input.required<Produit>();
  readonly points = computed(() => pointsDepart(this.p()));
  readonly zone = computed(() => zoneDepart(this.p()));
  readonly surCarte = computed(() => departSurCarte(this.p()));
  readonly exclusion = computed(() => enZones(this.zone()).some((z) => z.exclusion));
  readonly itineraire = lienItineraire;

  readonly avance = computed(() => {
    const m = this.p().minutesAvance;
    if (m == null || this.p().modePriseEnCharge === 'ARRETS' && this.p().typeDepart !== 'RENDEZ_VOUS') return ''; // chaque arrêt a son heure
    const rdv = this.p().typeDepart === 'RENDEZ_VOUS';
    if (!m) return rdv ? 'Présentez-vous à l’heure du départ.' : 'Passage à l’heure du début.';
    return rdv ? `Présentez-vous ${m} minutes avant.` : `Passage ${m} minutes avant le début.`;
  });
}
