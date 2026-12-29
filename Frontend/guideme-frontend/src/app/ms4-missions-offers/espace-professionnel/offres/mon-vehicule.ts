import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiMs4, Vehicule } from '../../api-ms4';
import { FicheVehicule } from '../../fiche-vehicule';

const initial: Vehicule = {marque:'',modele:'',type:'Berline',places:4,bagages:2,climatisation:true,disponible:true,photo:null};

@Component({
  selector:'app-mon-vehicule',
  imports:[FormsModule,FicheVehicule],
  templateUrl:'./mon-vehicule.html',
  styleUrl:'./mon-vehicule.scss'
})
export class MonVehicule {
  private readonly api = inject(ApiMs4);
  readonly vehicules = input.required<Vehicule[]>();
  readonly sauvegarde = output<Vehicule[]>();
  readonly retrait = signal<number|null>(null);
  readonly erreur = signal('');
  readonly attente = signal(false);
  readonly types = ['Citadine','Berline','SUV','4×4','Monospace','Van','Minibus','Autocar','Autre'];
  saisie = {...initial};

  async supprimer(id:number) {
    if (this.attente() || this.retrait() !== id) return;
    this.attente.set(true);
    this.erreur.set('');
    try {
      this.sauvegarde.emit(await this.api.supprimerVehicule(id));
      this.retrait.set(null);
    } catch {
      this.erreur.set('Impossible de retirer ce véhicule.');
    } finally { this.attente.set(false); }
  }

  ouvrir(dialogue: HTMLDialogElement, fiche: Vehicule = initial) {
    this.retrait.set(null);
    this.saisie = {...fiche};
    this.erreur.set('');
    dialogue.showModal();
  }

  async importer(champ: HTMLInputElement) {
    const fichier = champ.files?.[0];
    if (!fichier) return;
    champ.value = '';
    this.erreur.set('');
    if (!['image/png','image/jpeg','image/webp'].includes(fichier.type) || fichier.size > 5*1024*1024) {
      this.erreur.set('Choisissez une photo JPEG, PNG ou WebP de 5 Mo maximum.');
      return;
    }
    this.attente.set(true);
    try {
      const image = await createImageBitmap(fichier);
      try {
        const ratio = Math.min(1,960/Math.max(image.width,image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1,Math.round(image.width*ratio));
        canvas.height = Math.max(1,Math.round(image.height*ratio));
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = 'white';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        const photo = canvas.toDataURL('image/jpeg',0.78);
        if (photo.length > 500000) throw new Error();
        this.saisie = {...this.saisie,photo};
      } finally { image.close(); }
    } catch { this.erreur.set('Image illisible ou trop grande. Choisissez une autre photo.'); }
    finally { this.attente.set(false); }
  }

  async enregistrer(dialogue: HTMLDialogElement) {
    if (this.attente()) return;
    this.erreur.set('');
    if (![this.saisie.places,this.saisie.bagages].every(Number.isInteger)) {
      this.erreur.set('Indiquez des nombres entiers pour les places et les valises.');
      return;
    }
    this.attente.set(true);
    try {
      const v = await this.api.enregistrerVehicule(this.saisie);
      this.sauvegarde.emit(v);
      dialogue.close();
    } catch (e) {
      this.erreur.set((e as {error?:{detail?:string}}).error?.detail || 'Impossible d’enregistrer le véhicule.');
    } finally { this.attente.set(false); }
  }
}
