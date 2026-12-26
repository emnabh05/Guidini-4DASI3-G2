import { computed, inject, resource } from '@angular/core';
import { ApiMs4, OffreMs4 } from '../api-ms4';

export interface MissionFiltre {
  id:number; titre:string; debut:string; fin:string; lieu:string; langue:string;
  nombreGuides:number; nombreChauffeurs:number;
}

export function couvre(o: OffreMs4, m: MissionFiltre) {
  return (o.typePrestation === 'GUIDE' ? m.nombreGuides : m.nombreChauffeurs) > 0 &&
    m.lieu.trim().toLowerCase() === o.localisation.toLowerCase() &&
    m.langue.toLowerCase() === o.langue.toLowerCase() &&
    m.debut >= o.disponibleDu && m.fin <= o.disponibleAu;
}

// Une vérification groupée par période. Une réponse périmée ne remplace pas le filtre courant.
export function disponibilites(periode: () => {debut:string;fin:string}|undefined) {
  const api = inject(ApiMs4);
  const verification = resource({
    params: computed(periode, {equal:(a,b) => a?.debut === b?.debut && a?.fin === b?.fin}),
    loader: async ({params}) => new Set(await api.occupes(params.debut,params.fin)),
  });
  return {
    attente:verification.isLoading, erreur:verification.error,
    libre:(id:number) => !periode() || (verification.hasValue() && !verification.value().has(id)),
    actualiser:() => verification.reload(),
  };
}
