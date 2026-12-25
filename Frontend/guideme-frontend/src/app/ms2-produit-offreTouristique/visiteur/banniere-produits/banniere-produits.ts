import { Component, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Bannière de la page « Produits » : amphithéâtre d'El Jem, recherche et thèmes. */
@Component({
  selector: 'app-banniere-produits',
  imports: [FormsModule],
  templateUrl: './banniere-produits.html',
  styleUrl: './banniere-produits.scss',
})
export class BanniereProduits {
  readonly q = model('');
  readonly theme = model('');
  readonly rechercher = output<void>();

  readonly themes = [
    { cle: 'culture', label: 'Culture', couleur: '#0b2a6f', trace: 'M3 9l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18' },
    { cle: 'nature', label: 'Nature', couleur: '#2ea44f', trace: 'M5 19C4 11 9 5 20 4c0 11-6 16-14 15zM5 19c3-5 6-8 10-10' },
    { cle: 'aventure', label: 'Aventure', couleur: '#f26a1b', trace: 'M13 4a1.5 1.5 0 100 3 1.5 1.5 0 000-3M9 21l2-6-3-3 3-4 4 3 3 1' },
    { cle: 'mer', label: 'Mer & Plage', couleur: '#1a56db', trace: 'M3 17c3 0 3-2 6-2s3 2 6 2 3-2 6-2M4 12C4 7 9 4 13 5c-3 1-4 4-3 7' },
    { cle: 'gastronomie', label: 'Gastronomie', couleur: '#d9570d', trace: 'M6 3v8a2 2 0 004 0V3M8 11v10M17 3c-2 2-2 6 0 8v10' },
  ];
}
