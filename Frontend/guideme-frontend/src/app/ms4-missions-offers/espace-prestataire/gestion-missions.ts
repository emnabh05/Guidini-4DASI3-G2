import { PortraitProfessionnel } from './portrait-professionnel';
import { DelaiInvitation } from '../delai-invitation';
import { aujourdHui } from '../dates-ms4';
import { couvre, disponibilites } from './disponibilites';
import { FicheVehicule } from '../fiche-vehicule';
import { Negociation } from '../negociation';
import { NotificationsService } from '../../ms7-complaints-notifications/notifications.service';
import { ProfessionalHub } from './professional-hub';
import { CatalogueOffres } from './catalogue-offres';
import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, effect, HostListener, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NavbarPrestataire } from './navbar-prestataire';
import { ApiMs4, statutsMission, InvitationMs4, MissionMs4, OffreMs4, ProfilOffreMs4 } from '../api-ms4';

type Statut = 'Publiée' | 'En cours' | 'En attente' | 'Terminée' | 'Annulée';
type ModeDialogue = 'creation' | 'modification' | 'details' | 'recherche' | 'offre';

interface MissionAgence {
  id: number;
  titre: string;
  description: string;
  lieu: string;
  debut: string;
  fin: string;
  langue: string;
  type: string;
  dureeInvitationMinutes: number;
  heureDebut: string;
  tarifGuide: number | null;
  tarifChauffeur: number | null;
  nombreGuides: number;
  nombreChauffeurs: number;
  postes: number;
  candidatures: number;
  statut: Statut;
  image: string;
}

const dates = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
@Component({
  selector: 'app-gestion-missions',
  host: { '[class.admin-ms4]': 'administration' },
  imports: [PortraitProfessionnel, FicheVehicule, ProfessionalHub, Negociation, CatalogueOffres, NavbarPrestataire, FormsModule, NgTemplateOutlet],
  templateUrl: './gestion-missions.html',
  styleUrl: './gestion-missions.scss',
})
export class GestionMissions {
  readonly aujourdHui = aujourdHui;
  private readonly api = inject(ApiMs4);
  private readonly dialogue = viewChild.required<ElementRef<HTMLDialogElement>>('dialogue');
  readonly missions = signal<MissionAgence[]>([]);
  readonly filtre = signal<Statut | ''>('');
  readonly page = signal(0);
  readonly invitations = signal<InvitationMs4[]>([]);
  readonly offres = signal<OffreMs4[]>([]);
  readonly listeOffres = viewChild(CatalogueOffres);
  readonly offreSelectionnee = signal<OffreMs4 | null>(null);
  readonly profilOffre = signal<ProfilOffreMs4 | null>(null);
  readonly messageProfil = signal('');
  readonly administration = inject(ActivatedRoute).snapshot.data['administration'] === true;
  readonly hub = inject(ActivatedRoute).snapshot.data['hub'] === true;
  readonly annuaire = viewChild(ProfessionalHub);
  readonly catalogue = inject(ActivatedRoute).snapshot.data['catalogue'] === true;
  readonly chargement = signal(true);
  readonly invitationsEnvoyees = computed(() => this.invitations().filter(i => i.origineInvitation !== 'SPONTANEE').length);
  readonly ouvertes = computed(() => this.missions().filter(m => m.statut === 'Publiée'));
  readonly missionsPourOffre = computed(() => {
    const offre = this.offreSelectionnee();
    if (!offre || offre.vehicule?.disponible === false) return [];
    return this.missions().filter(mission =>
      mission.statut === 'Publiée' &&
      couvre(offre, mission) &&
      !this.invitationsMission(mission.id).some(i => i.prestataireId === offre.prestataireId));
  });
  tarifOffre: number|null = null;
  readonly missionOffreId = signal<number|null>(null);
  readonly periodeOffreChoisie = computed(() => this.missionsPourOffre().find(m => m.id === this.missionOffreId()));
  readonly planning = disponibilites(this.periodeOffreChoisie);
  readonly selectee = signal<MissionAgence | null>(null);
  private readonly delai = inject(DelaiInvitation);
  readonly filtreReponses = signal<'Toutes' | 'À traiter' | 'Spontanées' | 'Retenues'>('Toutes');
  readonly metierReponses = signal<'' | 'GUIDE' | 'CHAUFFEUR'>('');
  readonly groupesReponses = computed(() => {
    const mission = this.selectee();
    const toutes = mission ? this.invitationsMission(mission.id).filter(i =>
      !this.metierReponses() || (i.typeProfessionnel ?? i.mission.typePrestation) === this.metierReponses()) : [];
    const aTraiter = toutes.filter(i => {
      if (!mission || mission.statut !== 'Publiée') return false;
      if (i.statut === 'ACCEPTEE') return this.peutRetenir(mission, i);
      return i.attendAgence && (i.statut === 'EN_ATTENTE' || i.statut === 'EN_NEGOCIATION')
        && !this.delai.expiree(i);
    });
    return [
      { nom: 'Toutes', liste: toutes },
      { nom: 'À traiter', liste: aTraiter },
      { nom: 'Spontanées', liste: toutes.filter(i => i.origineInvitation === 'SPONTANEE') },
      { nom: 'Retenues', liste: toutes.filter(i => i.statut === 'RETENUE') },
    ] as const;
  });
  readonly reponsesVisibles = computed(() =>
    this.groupesReponses().find(g => g.nom === this.filtreReponses())?.liste ?? []);
  readonly message = signal('');
  readonly operationEnCours = signal(false);
  readonly taillePage = 3;
  readonly pagePrecedente = (page: number) => page - 1;
  readonly pageSuivante = (page: number) => page + 1;
  readonly filtres: { nom: string; valeur: Statut | '' }[] = [
    { nom: 'Toutes', valeur: '' }, { nom: 'Publiées', valeur: 'Publiée' },
    { nom: 'En cours', valeur: 'En cours' }, { nom: 'Terminées', valeur: 'Terminée' },
    { nom: 'Annulées', valeur: 'Annulée' },
  ];
  readonly legende: { nom: string; valeur: Statut; couleur: string }[] = [
    { nom: 'En cours', valeur: 'En cours', couleur: '#2eb856' },
    { nom: 'Publiées', valeur: 'Publiée', couleur: '#5aa7f7' },
    { nom: 'En attente', valeur: 'En attente', couleur: '#ffc526' },
    { nom: 'Terminées', valeur: 'Terminée', couleur: '#aeb7c9' },
    { nom: 'Annulées', valeur: 'Annulée', couleur: '#f08088' },
  ];
  readonly resultats = computed(() => this.missions().filter(({ statut }) => !this.filtre() || statut === this.filtre()));
  readonly visibles = computed(() => this.resultats().slice(this.page() * this.taillePage, (this.page() + 1) * this.taillePage));
  readonly reponses = computed(() => this.missions().reduce((total, mission) => total + mission.candidatures, 0));
  readonly graphique = computed(() => {
    const total = this.missions().length;
    if (!total) return '#e5ecf8';
    let debut = 0;
    return 'conic-gradient(' + this.legende.map(({ valeur, couleur }) => {
      const fin = debut + (this.compter(valeur) / total) * 100;
      const segment = couleur + ' ' + debut + '% ' + fin + '%';
      debut = fin;
      return segment;
    }).join(', ') + ')';
  });
  modeRecherche: 'manuelle' | 'automatique' = 'manuelle';
  missionRecherche: number | null = null;
  resultatsProfils: { id: number; nom: string; langue: string }[] = [];
  readonly modeDialogue = signal<ModeDialogue>('details');
  readonly delais = [
    { minutes: 1, texte: '1 minute · test' }, { minutes: 15, texte: '15 minutes' },
    { minutes: 60, texte: '1 heure' }, { minutes: 360, texte: '6 heures' },
    { minutes: 1440, texte: '24 heures' }, { minutes: 2880, texte: '48 heures' },
  ];
  formulaire = this.nouvelleMission();
  erreur = '';

  readonly icones: Record<string, string> = {
    brief: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18M11 13v2h2v-2',
    people: 'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-4M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm5-3a3 3 0 0 1 0 6',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
    check: 'm7 12 3 3 7-7M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z',
    calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 14h2m4 0h2m-8 3h2',
    plus: 'M12 4v16M4 12h16',
    pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    person: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 22v-2a8 8 0 0 1 16 0v2',
    car: 'M4 11l2-5h12l2 5v7H4zM4 14h16M5 18v2m14-2v2',
    eye: 'M2 12c2-4 6-7 10-7s8 3 10 7c-2 4-6 7-10 7s-8-3-10-7zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    search: 'm15 15 5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
    bars: 'M3 15h4v6H3zM10 10h4v11h-4zM17 3h4v18h-4z',
  };

  constructor() {
    const notifications = inject(NotificationsService);
    effect(() => {
      notifications.liste();
      void this.charger();
    });
    const route = inject(ActivatedRoute);
    if (!this.catalogue && route.snapshot.queryParamMap.get('action') === 'creer') {
      afterNextRender(() => this.ouvrir(this.dialogue().nativeElement, 'creation'));
    }
  }

  compter(statut: Statut | ''): number {
    return statut ? this.missions().filter((mission) => mission.statut === statut).length : this.missions().length;
  }

  filtrer(statut: Statut | ''): void {
    this.filtre.set(statut);
    this.page.set(0);
  }

  periode(mission: MissionAgence): string {
    return dates.formatRange(new Date(mission.debut), new Date(mission.fin));
  }

  ouvrir(dialogue: HTMLDialogElement, mode: ModeDialogue, mission?: MissionAgence): void {
    this.erreur = '';
    this.modeDialogue.set(mode);
    this.selectee.set(mission ?? null);
    this.filtreReponses.set('Toutes');
    this.metierReponses.set('');
    if (mode === 'creation') this.formulaire = this.nouvelleMission();
    if (mode === 'modification' && mission) this.formulaire = { ...mission };
    if (mode === 'recherche') {
      this.missionRecherche = this.missions().find(({ statut }) => statut === 'Publiée')?.id ?? null;
      this.trouverProfils();
    }
    dialogue.showModal();
  }

  async creer(dialogue: HTMLDialogElement) {
    const { titre, description, lieu, debut, fin, langue, nombreGuides, nombreChauffeurs } = this.formulaire;
    if ((debut && debut < aujourdHui()) || (fin && fin < aujourdHui())) {
      this.erreur = 'Choisissez des dates à partir d’aujourd’hui.';
      return;
    }
    if (![titre, description, lieu, langue].every(valeur => valeur.trim())
      || !debut || !fin || fin < debut || !this.formulaire.heureDebut
      || ![nombreGuides, nombreChauffeurs].every(n => Number.isInteger(n) && n >= 0)
      || nombreGuides + nombreChauffeurs < 1 || nombreGuides + nombreChauffeurs > 2147483647) {
      this.erreur = 'Renseignez les champs et vérifiez les dates et le nombre de postes.';
      return;
    }
    const tarifGuide = nombreGuides ? this.formulaire.tarifGuide : null;
    const tarifChauffeur = nombreChauffeurs ? this.formulaire.tarifChauffeur : null;
    if ([tarifGuide, tarifChauffeur].some(t => t != null && (t <= 0 || t >= 1e9))) {
      this.erreur = 'Saisissez un prix positif ou laissez le tarif vide.';
      return;
    }
    await this.effectuer(async () => {
      await this.api.enregistrerMission({
        titre, description, lieu, langue, dateDebut: debut, dateFin: fin,
        nombreGuides, nombreChauffeurs,
        tarifGuide, tarifChauffeur,
        heureDebut: this.formulaire.heureDebut,
        dureeInvitationMinutes: this.formulaire.dureeInvitationMinutes,
      }, this.modeDialogue() === 'modification' ? this.selectee()?.id : undefined);
      dialogue.close();
    }, 'Mission enregistrée.');
  }

  async changerStatut(mission: MissionAgence, statut: 'Publiée' | 'Annulée' | 'Terminée') {
    const actions = { Publiée: 'publier', Annulée: 'annuler', Terminée: 'terminer' } as const;
    await this.effectuer(async () => {
      await this.api.changerMission(mission.id, actions[statut]);
    }, 'Statut de la mission mis à jour.');
  }

  async trouverProfils() {
    this.message.set('');
    this.erreur = '';
    const mission = this.missions().find(({ id }) => id === this.missionRecherche);
    this.resultatsProfils = [];
    if (!mission || this.modeRecherche !== 'manuelle') return;
    try {
      const recherches = [];
      if (mission.nombreGuides > 0) recherches.push(this.api.professionnels('GUIDE', mission.langue));
      if (mission.nombreChauffeurs > 0) recherches.push(this.api.professionnels('CHAUFFEUR', mission.langue));
      const [listes, occupes] = await Promise.all([Promise.all(recherches), this.api.occupes(mission.debut,mission.fin)]);
      const profils = listes.flat().filter(p => !occupes.includes(p.idUtilisateur));
      if (this.missionRecherche === mission.id) {
        this.resultatsProfils = profils.map(p => ({ id: p.idUtilisateur, nom: p.prenom + ' ' + p.nom, langue: p.langues }));
      }
    } catch {
      this.erreur = 'Impossible de rechercher les profils MS1.';
    }
  }

  invite(profilId: number) {
    return this.invitations().some(i => i.mission.id === this.missionRecherche && i.prestataireId === profilId);
  }

  async inviter(profilId: number) {
    const missionId = this.missionRecherche;
    if (missionId === null || this.invite(profilId)) return;
    await this.effectuer(() => this.api.inviter(missionId, profilId), 'Invitation envoyée.');
  }

  async inviterAutomatiquement() {
    const missionId = this.missionRecherche;
    if (missionId === null) return;
    await this.effectuer(() => this.api.inviterAutomatiquement(missionId), invitations => {
      if (!invitations.length) return 'Aucune nouvelle invitation à envoyer.';
      return invitations.length === 1 ? '1 invitation envoyée.' : `${invitations.length} invitations envoyées.`;
    });
  }

  periodeOffre(offre: OffreMs4) {
    return dates.formatRange(new Date(offre.disponibleDu), new Date(offre.disponibleAu));
  }

  ouvrirOffre(dialogue: HTMLDialogElement, offre: OffreMs4) {
    this.tarifOffre = offre.tarifPropose;
    this.offreSelectionnee.set(offre);
    this.profilOffre.set(null);
    this.messageProfil.set('');
    const choix = this.annuaire()?.mission();
    this.missionOffreId.set(this.missionsPourOffre().find(m => m.id === choix?.id)?.id ?? null);
    this.planning.actualiser();
    this.ouvrir(dialogue, 'offre');
    if (offre.typePrestation === 'CHAUFFEUR') {
      this.api.detailOffre(offre.id).then(detail => {
        if (this.offreSelectionnee() === offre) this.offreSelectionnee.set(detail);
      }).catch(() => {
        if (this.offreSelectionnee() === offre) this.messageProfil.set('Impossible d’actualiser la fiche véhicule.');
      });
    }
  }

  async consulterProfilOffre(offre: OffreMs4) {
    this.messageProfil.set('Chargement du profil…');
    try {
      const profil = await this.api.profilProfessionnel(offre.prestataireId);
      if (this.offreSelectionnee()?.id !== offre.id) return;
      this.profilOffre.set(profil);
      this.messageProfil.set('');
    } catch (erreur) {
      if (this.offreSelectionnee()?.id !== offre.id) return;
      this.messageProfil.set((erreur as { status?: number }).status === 404
        ? 'Ce professionnel n’a pas encore renseigné son profil.'
        : 'Impossible de charger le profil professionnel.');
    }
  }

  nombreRetenus(id: number, type: 'GUIDE' | 'CHAUFFEUR') {
    return this.invitationsMission(id).filter(invitation =>
      invitation.statut === 'RETENUE' && (invitation.typeProfessionnel ?? invitation.mission.typePrestation) === type).length;
  }

  peutRetenir(mission: MissionAgence, invitation: InvitationMs4) {
    const type = invitation.typeProfessionnel ?? invitation.mission.typePrestation;
    if (type === null) return false;
    const places = type === 'GUIDE' ? mission.nombreGuides : mission.nombreChauffeurs;
    return this.nombreRetenus(mission.id, type) < places;
  }

  async inviterDepuisOffre(dialogue: HTMLDialogElement) {
    const offre = this.offreSelectionnee();
    const missionId = this.missionOffreId();
    if (!offre || !this.periodeOffreChoisie() || missionId === null || !this.planning.libre(offre.prestataireId)) return;
    const tarif = this.tarifOffre;
    if (tarif == null || tarif <= 0 || tarif >= 1e9 || Number(tarif.toFixed(3)) !== tarif) {
      this.erreur = 'Indiquez un tarif positif avec trois décimales maximum.';
      return;
    }
    await this.effectuer(async () => {
      await this.api.inviterDepuisOffre(missionId, offre.id, tarif);
      dialogue.close();
    }, 'Invitation envoyée.');
  }

  invitationsMission(id: number) {
    return this.invitations().filter(i => i.mission.id === id);
  }

  async selectionner(id: number) {
    await this.effectuer(() => this.api.selectionner(id), 'Professionnel retenu.');
  }

  private lecture = 0;
  private detailInitial = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('detail'));

  @HostListener('window:focus')
  async charger() {
    const lecture = ++this.lecture;
    try {
      const [missions, invitations, offres] = await Promise.all([
        this.api.missions(), this.api.invitations(), this.catalogue ? this.api.offres() : [],
      ]);
      if (lecture !== this.lecture) return;
      if (this.message().startsWith('Impossible de charger MS4')) this.message.set('');
      this.invitations.set(invitations);
      this.offres.set(offres);
      this.missions.set(missions.map(m => this.convertir(m)));
      if (this.detailInitial && this.dialogue().nativeElement.isConnected) {
        const id = this.detailInitial;
        this.detailInitial = 0;
        const mission = this.missions().find(m => m.id === id);
        const offre = offres.find(o => o.id === id);
        if (this.catalogue && offre) this.ouvrirOffre(this.dialogue().nativeElement, offre);
        else if (!this.catalogue && mission) this.ouvrir(this.dialogue().nativeElement, 'details', mission);
        else this.message.set('Cet élément n’est plus disponible.');
      }
      const selection = this.selectee()?.id;
      if (selection) this.selectee.set(this.missions().find(m => m.id === selection) ?? null);
      this.page.update(page => Math.min(page, Math.max(0, Math.ceil(this.resultats().length / this.taillePage) - 1)));
    } catch {
      this.message.set('Impossible de charger MS4. Vérifiez votre connexion.');
    } finally {
      this.chargement.set(false);
    }
  }

  private convertir(m: MissionMs4): MissionAgence {
    return {
      id: m.id, titre: m.titre, description: m.description,
      lieu: m.lieu, langue: m.langue, debut: m.dateDebut, fin: m.dateFin, postes: m.nombreProfessionnels,
      heureDebut: m.heureDebut.slice(0, 5), dureeInvitationMinutes: m.dureeInvitationMinutes,
      tarifGuide: m.tarifGuide, tarifChauffeur: m.tarifChauffeur,
      nombreGuides: m.nombreGuides ?? (m.typePrestation === 'GUIDE' ? m.nombreProfessionnels : 0),
      nombreChauffeurs: m.nombreChauffeurs ?? (m.typePrestation === 'CHAUFFEUR' ? m.nombreProfessionnels : 0),
      type: m.typePrestation === 'GUIDE' ? 'Guide' : m.typePrestation === 'CHAUFFEUR' ? 'Chauffeur' : 'Guide et chauffeur',
      statut: statutsMission[m.statut],
      candidatures: this.invitationsMission(m.id).filter(i =>
        i.statut === 'EN_NEGOCIATION' || i.statut === 'ACCEPTEE' || i.statut === 'REFUSEE' || i.statut === 'RETENUE').length,
      image: m.typePrestation === 'GUIDE' ? '/images/carthage.jpg' : '/images/sahara.jpg',
    };
  }

  private async effectuer<T>(operation: () => Promise<T>, succes: string | ((resultat: T) => string)) {
    if (this.operationEnCours()) return;
    this.operationEnCours.set(true);
    this.message.set('');
    this.erreur = '';
    try {
      const resultat = await operation();
      this.message.set(typeof succes === 'string' ? succes : succes(resultat));
      await this.charger();
    } catch (erreur) {
      this.erreur = (erreur as { error?: { detail?: string } }).error?.detail || 'L’opération a échoué.';
    } finally {
      this.operationEnCours.set(false);
    }
  }

  private nouvelleMission(): Omit<MissionAgence, 'id' | 'image'> {
    return { titre: '', description: '', lieu: '', debut: '', fin: '', langue: 'Français', type: 'Guide',
      heureDebut: '09:00', dureeInvitationMinutes: 1440,
      tarifGuide: null, tarifChauffeur: null, nombreGuides: 1, nombreChauffeurs: 0, postes: 1, candidatures: 0, statut: 'En attente' };
  }
}
