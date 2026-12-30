import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export interface DocumentResponse {
  idDocument: number;
  typeDocument: string;
  numeroDocument: string | null;
  dateExpiration: string | null;
  cheminFichier: string;
  statutVerification: 'EN_ATTENTE' | 'VALIDE' | 'REFUSE';
  motifRefus: string | null;
  dateDepot: string;
}

/** Rôles qui doivent faire valider des documents avant l'activation de leur compte. */
export const ROLES_AVEC_DOCUMENTS = ['PRESTATAIRE', 'GUIDE', 'CHAUFFEUR'];

const LIBELLES: Record<string, string> = {
  CIN: "Carte d'identité (CIN)", PASSEPORT: 'Passeport', CARTE_PRO_GUIDE: 'Carte professionnelle de guide',
  PERMIS_CONDUIRE: 'Permis de conduire', LICENCE_TRANSPORT: 'Licence de transport', CARTE_GRISE: 'Carte grise',
  ASSURANCE: 'Assurance', LICENCE_AGENCE: "Licence d'agence", REGISTRE_COMMERCE: 'Registre de commerce',
};
const STATUTS: Record<string, string> = { EN_ATTENTE: 'En attente', VALIDE: 'Validé', REFUSE: 'Refusé' };

export const libelleDocument = (type: string) => LIBELLES[type] ?? type;
export const libelleStatutDocument = (statut: string) => STATUTS[statut] ?? statut;

/** Télécharge le fichier d'un document (MS1 le réserve à son propriétaire et à l'administrateur). */
export function telechargerDocument(http: HttpClient, d: DocumentResponse): Observable<void> {
  return http.get(`/api/documents/${d.idDocument}/fichier`, { responseType: 'blob' }).pipe(map((contenu) => {
    const url = URL.createObjectURL(contenu);
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = d.cheminFichier;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }));
}
