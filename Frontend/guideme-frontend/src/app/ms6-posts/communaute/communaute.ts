import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Session, Utilisateur } from '../../ms1-users/session';
import { Commentaire, PorteePosts, Post, StatutPost, UtilisateurPublic } from '../post.model';
import { PostService, messageErreur } from '../post.service';

interface FilDiscussion { c: Commentaire; niveau: number; }

const CLE_AUTEUR = 'ms6.idAuteur';

const LIBELLES_ROLE: Record<string, string> = {
  TOURISTE: 'Touriste',
  PRESTATAIRE: 'Prestataire',
  GUIDE: 'Guide',
  CHAUFFEUR: 'Chauffeur',
  ADMIN: 'Administrateur',
};

@Component({
  selector: 'app-communaute',
  imports: [FormsModule, DatePipe, RouterLink],
  templateUrl: './communaute.html',
  styleUrl: './communaute.scss',
})
export class Communaute implements OnInit {
  private readonly api = inject(PostService);
  private readonly session = inject(Session);

  readonly portees: { label: string; portee: PorteePosts }[] = [
    { label: 'Fil complet', portee: 'TOUS' },
    { label: 'Mes publications', portee: 'MIENS' },
    { label: 'Autres membres', portee: 'AUTRES' },
  ];

  readonly filtres: { label: string; statut: StatutPost | null }[] = [
    { label: 'Tous', statut: null },
    { label: 'Publiés', statut: 'PUBLIE' },
    { label: 'Brouillons', statut: 'BROUILLON' },
    { label: 'Archivés', statut: 'ARCHIVE' },
  ];

  readonly libelleStatut: Record<StatutPost, string> = {
    PUBLIE: 'Publié',
    BROUILLON: 'Brouillon',
    ARCHIVE: 'Archivé',
  };

  // ---------- état ----------
  posts = signal<Post[]>([]);
  portee = signal<PorteePosts>('TOUS');
  filtre = signal<StatutPost | null>(null);
  auteurFiltre = signal<{ id: number; nom: string } | null>(null);
  recherche = signal('');
  chargement = signal(true);
  erreur = signal('');
  info = signal('');

  /** Profil MS1 de l'utilisateur courant (connecté via JWT ou récupéré pour le mode démo). */
  utilisateurConnecte = computed(() => this.session.connecte());
  estConnecte = computed(() => this.utilisateurConnecte() !== null);
  profilDemo = signal<UtilisateurPublic | null>(null);
  idDemo = signal(this.lireAuteurDemo());

  idAuteur = computed(() => this.utilisateurConnecte()?.id ?? this.idDemo());
  roleCourant = computed(() => this.utilisateurConnecte()?.role ?? this.profilDemo()?.role ?? null);
  estAdmin = computed(() => this.roleCourant()?.toUpperCase() === 'ADMIN');

  nomCourant = computed(() => {
    const u = this.utilisateurConnecte();
    if (u) {
      const complet = `${u.prenom ?? ''} ${u.nom ?? ''}`.trim();
      return complet || `Utilisateur n°${u.id}`;
    }
    const demo = this.profilDemo();
    if (demo && demo.idUtilisateur === this.idDemo()) {
      const complet = `${demo.prenom ?? ''} ${demo.nom ?? ''}`.trim();
      if (complet) return complet;
    }
    return `Utilisateur n°${this.idAuteur()}`;
  });

  initialesCourantes = computed(() => {
    const u = this.utilisateurConnecte();
    const nom = u?.nom ?? (this.profilDemo()?.idUtilisateur === this.idDemo() ? this.profilDemo()?.nom : undefined);
    const prenom = u?.prenom ?? (this.profilDemo()?.idUtilisateur === this.idDemo() ? this.profilDemo()?.prenom : undefined);
    return this.calculerInitiales(this.idAuteur(), prenom, nom);
  });

  filtresVisibles = computed(() =>
    this.portee() === 'AUTRES'
      ? this.filtres.filter((f) => f.statut === null || f.statut === 'PUBLIE')
      : this.filtres,
  );

  postsVisibles = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    const liste = this.posts();
    if (!q) return liste;
    return liste.filter((p) =>
      p.titre.toLowerCase().includes(q)
      || p.contenu.toLowerCase().includes(q)
      || p.auteurNomComplet.toLowerCase().includes(q)
      || this.libelleRole(p.auteurRole).toLowerCase().includes(q),
    );
  });

  nbPosts = computed(() => this.postsVisibles().length);

  // création
  nouveau = { titre: '', contenu: '', imageUrl: '', brouillon: false };
  envoiPost = signal(false);
  composerOuvert = signal(false);

  // édition d'un post
  enEdition = signal<number | null>(null);
  edition = { titre: '', contenu: '', imageUrl: '' };

  // commentaires, par post
  ouverts = signal<Set<number>>(new Set());
  commentaires = signal<Record<number, Commentaire[]>>({});
  saisie: Record<number, string> = {};
  reponseA = signal<Record<number, Commentaire | null>>({});
  commentaireEdite = signal<number | null>(null);
  texteEdite = '';

  ngOnInit() {
    this.synchroniserProfilCourant();
    this.charger();
  }

  // ---------- identité ----------
  private synchroniserProfilCourant() {
    const u = this.utilisateurConnecte();
    if (u) {
      if (!u.nom || !u.prenom) {
        this.api.getUtilisateur(u.id).subscribe((profil) => {
          if (profil) {
            const complet: Utilisateur = {
              ...u,
              nom: profil.nom,
              prenom: profil.prenom,
            };
            this.session.definirProfil(complet);
          }
        });
      }
      return;
    }
    this.chargerProfilDemo(this.idDemo());
  }

  private chargerProfilDemo(id: number) {
    this.api.getUtilisateur(id).subscribe((profil) => {
      if (this.idDemo() === id) {
        this.profilDemo.set(profil);
      }
    });
  }

  changerAuteur(valeur: number) {
    const id = Math.max(1, Math.floor(Number(valeur) || 1));
    this.idDemo.set(id);
    this.profilDemo.set(null);
    try { localStorage.setItem(CLE_AUTEUR, String(id)); } catch { /* stockage indisponible */ }
    this.chargerProfilDemo(id);
    this.charger();
  }

  // ---------- posts ----------
  charger() {
    this.chargement.set(true);
    this.erreur.set('');
    const auteur = this.auteurFiltre();
    const requete = auteur
      ? this.api.getPostsAuteur(auteur.id, this.idAuteur())
      : this.api.getPosts({
          statut: this.filtre(),
          viewerId: this.idAuteur(),
          portee: this.portee(),
        });

    requete.subscribe({
      next: (p) => { this.posts.set(p); this.chargement.set(false); },
      error: (e) => { this.erreur.set(messageErreur(e)); this.chargement.set(false); },
    });
  }

  choisirPortee(portee: PorteePosts) {
    this.auteurFiltre.set(null);
    this.portee.set(portee);
    if (portee === 'AUTRES' && (this.filtre() === 'BROUILLON' || this.filtre() === 'ARCHIVE')) {
      this.filtre.set(null);
    }
    this.charger();
  }

  choisirFiltre(statut: StatutPost | null) {
    this.auteurFiltre.set(null);
    this.filtre.set(statut);
    this.charger();
  }

  filtrerParAuteur(p: Post) {
    if (this.auteurFiltre()?.id === p.idAuteur) {
      this.effacerFiltreAuteur();
      return;
    }
    this.auteurFiltre.set({ id: p.idAuteur, nom: p.auteurNomComplet });
    this.charger();
  }

  effacerFiltreAuteur() {
    this.auteurFiltre.set(null);
    this.charger();
  }

  publier(form: NgForm) {
    if (form.invalid) { form.control.markAllAsTouched(); return; }
    this.envoiPost.set(true);
    const meta = this.metadataAuteurCourant();
    this.api.creerPost({
      idAuteur: this.idAuteur(),
      titre: this.nouveau.titre.trim(),
      contenu: this.nouveau.contenu.trim(),
      imageUrl: this.nouveau.imageUrl.trim() || null,
      statut: this.nouveau.brouillon ? 'BROUILLON' : 'PUBLIE',
      ...meta,
    }).subscribe({
      next: () => {
        this.envoiPost.set(false);
        this.notifier(this.nouveau.brouillon ? 'Brouillon enregistré ✓' : 'Publication en ligne ✓');
        form.resetForm({ titre: '', contenu: '', imageUrl: '', brouillon: false });
        this.composerOuvert.set(false);
        if (this.portee() === 'AUTRES') {
          this.portee.set('TOUS');
        }
        this.charger();
      },
      error: (e) => { this.envoiPost.set(false); this.erreur.set(messageErreur(e)); },
    });
  }

  ouvrirEdition(p: Post) {
    this.enEdition.set(p.idPost);
    this.edition = { titre: p.titre, contenu: p.contenu, imageUrl: p.imageUrl ?? '' };
  }

  enregistrerEdition(p: Post) {
    if (!this.edition.titre.trim() || !this.edition.contenu.trim()) return;
    this.api.modifierPost(p.idPost, {
      titre: this.edition.titre.trim(),
      contenu: this.edition.contenu.trim(),
      imageUrl: this.edition.imageUrl.trim() || null,
    }, this.idAuteur()).subscribe({
      next: (maj) => { this.remplacer(maj); this.enEdition.set(null); this.notifier('Publication modifiée ✓'); },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  changerStatut(p: Post, statut: StatutPost) {
    this.api.changerStatut(p.idPost, statut, this.idAuteur()).subscribe({
      next: (maj) => {
        if (this.filtre() && maj.statut !== this.filtre()) {
          this.posts.update((l) => l.filter((x) => x.idPost !== maj.idPost));
        } else {
          this.remplacer(maj);
        }
        this.notifier(`Statut : ${this.libelleStatut[statut]}`);
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  supprimer(p: Post) {
    if (!confirm(`Supprimer « ${p.titre} » et tous ses commentaires ?`)) return;
    this.api.supprimerPost(p.idPost, this.idAuteur(), this.roleCourant()).subscribe({
      next: () => { this.posts.update((l) => l.filter((x) => x.idPost !== p.idPost)); this.notifier('Publication supprimée'); },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  // ---------- commentaires ----------
  basculerCommentaires(p: Post) {
    const set = new Set(this.ouverts());
    if (set.has(p.idPost)) { set.delete(p.idPost); this.ouverts.set(set); return; }
    set.add(p.idPost);
    this.ouverts.set(set);
    this.chargerCommentaires(p.idPost);
  }

  chargerCommentaires(idPost: number) {
    this.api.getCommentaires(idPost).subscribe({
      next: (c) => {
        this.commentaires.update((m) => ({ ...m, [idPost]: c }));
        this.posts.update((liste) =>
          liste.map((p) => (p.idPost === idPost ? { ...p, nombreCommentaires: c.length } : p)),
        );
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  /** Commentaires dans l'ordre de lecture : chaque réponse sous son parent, avec son niveau d'indentation. */
  fil(idPost: number): FilDiscussion[] {
    const tous = this.commentaires()[idPost] ?? [];
    const enfants = new Map<number | null, Commentaire[]>();
    for (const c of tous) {
      const cle = c.idCommentaireParent ?? null;
      enfants.set(cle, [...(enfants.get(cle) ?? []), c]);
    }
    const res: FilDiscussion[] = [];
    const parcourir = (parent: number | null, niveau: number) => {
      for (const c of enfants.get(parent) ?? []) {
        res.push({ c, niveau: Math.min(niveau, 4) });
        parcourir(c.idCommentaire, niveau + 1);
      }
    };
    parcourir(null, 0);
    return res;
  }

  repondre(p: Post, c: Commentaire | null) {
    this.reponseA.update((m) => ({ ...m, [p.idPost]: c }));
  }

  commenter(p: Post) {
    const texte = (this.saisie[p.idPost] ?? '').trim();
    if (!texte) return;
    const parent = this.reponseA()[p.idPost];
    const meta = this.metadataAuteurCourant();
    this.api.commenter(p.idPost, {
      idAuteur: this.idAuteur(),
      contenu: texte,
      idCommentaireParent: parent?.idCommentaire ?? null,
      ...meta,
    }).subscribe({
      next: () => {
        this.saisie[p.idPost] = '';
        this.repondre(p, null);
        this.chargerCommentaires(p.idPost);
      },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  editerCommentaire(c: Commentaire) {
    this.commentaireEdite.set(c.idCommentaire);
    this.texteEdite = c.contenu;
  }

  enregistrerCommentaire(c: Commentaire) {
    const texte = this.texteEdite.trim();
    if (!texte) return;
    this.api.modifierCommentaire(c.idCommentaire, texte, this.idAuteur()).subscribe({
      next: () => { this.commentaireEdite.set(null); this.chargerCommentaires(c.idPost); },
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  supprimerCommentaire(c: Commentaire) {
    if (!confirm('Supprimer ce commentaire et ses réponses ?')) return;
    this.api.supprimerCommentaire(c.idCommentaire, this.idAuteur(), this.roleCourant()).subscribe({
      next: () => this.chargerCommentaires(c.idPost),
      error: (e) => this.erreur.set(messageErreur(e)),
    });
  }

  // ---------- permissions & utilitaires ----------
  estMoi(idAuteur: number): boolean {
    return idAuteur === this.idAuteur();
  }

  peutModifierPost(p: Post): boolean {
    return p.idAuteur === this.idAuteur();
  }

  peutSupprimerPost(p: Post): boolean {
    return p.idAuteur === this.idAuteur() || this.estAdmin();
  }

  peutModifierCommentaire(c: Commentaire): boolean {
    return c.idAuteur === this.idAuteur();
  }

  peutSupprimerCommentaire(c: Commentaire): boolean {
    return c.idAuteur === this.idAuteur() || this.estAdmin();
  }

  nbCommentaires(p: Post): number {
    return this.commentaires()[p.idPost]?.length ?? p.nombreCommentaires ?? 0;
  }

  libelleRole(role: string | null | undefined): string {
    if (!role) return '';
    return LIBELLES_ROLE[role.toUpperCase()] ?? role;
  }

  tempsRelatif(dateIso: string): string {
    const d = new Date(dateIso).getTime();
    if (Number.isNaN(d)) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - d) / 1000));
    if (diffSec < 60) return "à l'instant";
    const min = Math.floor(diffSec / 60);
    if (min < 60) return `il y a ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `il y a ${h} h`;
    const j = Math.floor(h / 24);
    if (j === 1) return 'hier';
    if (j < 30) return `il y a ${j} j`;
    return '';
  }

  private metadataAuteurCourant() {
    const u = this.utilisateurConnecte();
    if (u) {
      return {
        auteurNom: u.nom ?? null,
        auteurPrenom: u.prenom ?? null,
        auteurRole: u.role ?? null,
      };
    }
    const demo = this.profilDemo();
    if (demo && demo.idUtilisateur === this.idDemo()) {
      return {
        auteurNom: demo.nom ?? null,
        auteurPrenom: demo.prenom ?? null,
        auteurRole: demo.role ?? null,
      };
    }
    return {};
  }

  private calculerInitiales(id: number, prenom?: string | null, nom?: string | null): string {
    const p = (prenom ?? '').trim();
    const n = (nom ?? '').trim();
    const init = `${p ? p[0].toUpperCase() : ''}${n ? n[0].toUpperCase() : ''}`;
    return init || `#${id}`;
  }

  private remplacer(maj: Post) {
    this.posts.update((l) => l.map((x) => (x.idPost === maj.idPost ? maj : x)));
  }

  private notifier(msg: string) {
    this.erreur.set('');
    this.info.set(msg);
    setTimeout(() => this.info.set(''), 2500);
  }

  private lireAuteurDemo(): number {
    try {
      const user = JSON.parse(localStorage.getItem('user') ?? 'null');
      if (user?.id) return Number(user.id);
      return Number(localStorage.getItem(CLE_AUTEUR)) || 1;
    } catch { return 1; }
  }
}
