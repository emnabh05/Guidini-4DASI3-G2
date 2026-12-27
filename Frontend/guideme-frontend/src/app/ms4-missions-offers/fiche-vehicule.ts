import { Component, input } from '@angular/core';
import type { Vehicule } from './api-ms4';

@Component({
  selector:'app-fiche-vehicule',
  template:`
    @let v = vehicule();
    @if (v.photo) { <img [src]="v.photo" [alt]="v.marque + ' ' + v.modele"> }
    <div>
      <strong>{{v.marque}} {{v.modele}} · {{v.type}}</strong>
      <p>{{v.places}} place(s) passagers · {{v.bagages}} valise(s) · {{v.climatisation ? 'Climatisé' : 'Sans climatisation'}}</p>
      <span [class.arret]="!v.disponible">{{v.disponible ? 'Véhicule disponible' : 'Véhicule indisponible'}}</span>
    </div>`,
  styles:`
    :host{display:flex;align-items:center;gap:12px;padding:12px;background:#f2f6ff;border-radius:14px;color:#142954;font-size:14px;flex-wrap:wrap}
    img{width:132px;height:88px;object-fit:cover;border-radius:10px}
    div{flex:1;min-width:150px;overflow-wrap:anywhere}
    p{margin:5px 0;color:#465978;font-size:13px}
    span{font-size:12px;color:#11734f;font-weight:700}.arret{color:#a52436}
  `
})
export class FicheVehicule {
  readonly vehicule = input.required<Vehicule>();
}
