import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Call, StreamVideoClient } from '@stream-io/video-client';
import { Attachment, Channel, LocalMessage, StreamChat, nsToMs } from 'stream-chat';
import { firstValueFrom } from 'rxjs';

/** MS7 vérifie qui peut écrire à qui ; les messages et la voix passent ensuite directement par Stream. */
const API = 'http://localhost:8080/api/messagerie';
/** Délai laissé à l'autre pour revenir après une coupure réseau avant de raccrocher. */
const RETOUR_MS = 6000;
/** Type d'appel Stream utilisé par MS7 pour la vidéo (TYPE_APPEL_VIDEO). */
const APPEL_VIDEO = 'default';
/** TrackType.VIDEO de Stream, recopié ici pour ne pas charger leur bibliothèque d'appels au démarrage. */
const PISTE_VIDEO = 2;
const TAILLE_MAX_IMAGE = 5 * 1024 * 1024;
const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

declare module 'stream-chat' {
  interface CustomUserData { profil?: string; }
  interface CustomMessageData { appel?: { etat: 'termine' | 'manque'; duree: number; video?: boolean }; }
  interface CustomAttachmentData { duree?: number; }
}

interface SessionStream { cle: string; utilisateurId: string; nom: string; jeton: string; }
export interface Contact { id: number; nom: string; role: string; }
export interface Conversation {
  id: string; nom: string; role: string; enLigne: boolean; nonLus: number; apercu: string; date: number; saisie: boolean;
  /** Mon dernier message : reçu, puis vu. null si l'autre a écrit en dernier. */
  coche: 'envoye' | 'vu' | null; muette: boolean;
}
export interface MessageVue {
  id: string; deMoi: boolean; auteur: string; texte: string; date: number; images: string[];
  voix: { url: string; duree: number } | null; appel: { etat: 'termine' | 'manque'; duree: number; video?: boolean } | null;
}
export interface AppelVue { nom: string; phase: 'sortant' | 'entrant' | 'connexion' | 'en-cours'; muet: boolean; debut: number;
  video: boolean; camera: boolean; }

@Injectable({ providedIn: 'root' })
export class MessagerieService {
  private readonly http = inject(HttpClient);
  private chat?: StreamChat;
  private video?: StreamVideoClient;
  private moi = '';
  /** Change à chaque connexion ou déconnexion : une réponse tardive d'un ancien compte est ignorée. */
  private tour = 0;
  private readonly abonnements: (() => void)[] = [];
  private jeton: { valeur: string; expire: number } | null = null;

  /** Les objets de Stream sont modifiés sur place : ce compteur prévient Angular. */
  private readonly version = signal(0);
  private readonly canaux = signal<Channel[]>([]);
  readonly etat = signal<'arret' | 'connexion' | 'pret' | 'erreur'>('arret');
  readonly horsLigne = signal(false);
  readonly erreur = signal('');
  readonly ouverte = signal<string | null>(null);
  readonly fenetreVisible = signal(false);
  readonly envoi = signal(false);
  readonly appel = signal<AppelVue | null>(null);
  /** Participants dont l'image est à afficher (appel vidéo). */
  readonly imageDistante = signal<string | null>(null);
  readonly imageLocale = signal<string | null>(null);

  private readonly canal = computed(() => this.canaux().find((c) => c.id === this.ouverte()));

  readonly conversations = computed<Conversation[]>(() => {
    this.version();
    return this.canaux().map((c) => this.versConversation(c)).sort((a, b) => b.date - a.date);
  });
  readonly nonLus = computed(() => this.conversations().reduce((total, c) => total + (c.muette ? 0 : c.nonLus), 0));
  readonly courante = computed(() => this.conversations().find((c) => c.id === this.ouverte()) ?? null);
  readonly messages = computed<MessageVue[]>(() => {
    this.version();
    return (this.canal()?.messagePaginator.items ?? []).filter((m) => m.type !== 'deleted').map((m) => this.versMessage(m));
  });
  readonly plusAnciens = computed(() => { this.version(); return this.canal()?.messagePaginator.hasMoreTail ?? false; });
  /** Heure de lecture du dernier message par l'autre personne (0 : jamais). */
  readonly vuLe = computed(() => {
    this.version();
    const canal = this.canal();
    return canal ? this.lecture(canal) : 0;
  });

  // ---------- Connexion ----------

  async connecter() {
    await this.deconnecter();
    const tour = this.tour;
    this.etat.set('connexion');
    try {
      const session = await this.ouvrirSession(tour);
      const chat = new StreamChat(session.cle);
      this.chat = chat;
      this.moi = session.utilisateurId;
      chat.on((e) => this.surEvenement(e.type, e as { channel_id?: string; online?: boolean }, tour));
      await chat.connectUser({ id: session.utilisateurId }, () => this.jetonStream(tour));
      if (tour !== this.tour) return void chat.disconnectUser();
      await this.chargerConversations(tour);
      if (tour !== this.tour) return;
      this.etat.set('pret');
      await this.preparerAppels(session, tour);
    } catch {
      if (tour === this.tour) this.etat.set('erreur');
    }
  }

  async deconnecter() {
    this.tour++;
    const { chat, video } = this;
    this.chat = this.video = undefined;
    this.jeton = null;
    this.quitterAppel();
    this.abonnements.splice(0).forEach((arreter) => arreter());
    this.canaux.set([]);
    this.ouverte.set(null);
    this.fenetreVisible.set(false);
    this.erreur.set('');
    this.horsLigne.set(false);
    this.etat.set('arret');
    await Promise.allSettled([chat?.disconnectUser(), video?.disconnectUser()]);
  }

  private async ouvrirSession(tour: number) {
    const session = await firstValueFrom(this.http.post<SessionStream>(`${API}/session`, {}));
    if (tour !== this.tour) throw new Error('Session remplacée');
    this.jeton = { valeur: session.jeton, expire: Date.now() + 50 * 60_000 };
    return session;
  }

  /** Stream redemande un jeton quand le sien expire ; MS7 en signe alors un nouveau. */
  private async jetonStream(tour: number) {
    if (tour === this.tour && this.jeton && this.jeton.expire > Date.now()) return this.jeton.valeur;
    return (await this.ouvrirSession(tour)).jeton;
  }

  private async chargerConversations(tour: number) {
    const canaux = await this.chat!.queryChannelsAndHydrate({
      filter_conditions: { type: 'messaging', members: { $in: [this.moi] } },
      sort: [{ field: 'last_message_at', direction: -1 }], limit: 30, message_limit: 30, presence: true,
    });
    if (tour !== this.tour) return;
    canaux.forEach((canal) => this.ecouter(canal));
    this.canaux.set(canaux);
  }

  private surEvenement(type: string, e: { channel_id?: string; online?: boolean }, tour: number) {
    if (tour !== this.tour) return;
    if (type === 'connection.changed') this.horsLigne.set(e.online === false);
    // Une autre personne vient d'ouvrir une conversation avec moi.
    if (type === 'notification.added_to_channel' && e.channel_id) void this.ajouterCanal(e.channel_id, tour).catch(() => undefined);
    // Après l'événement : Stream met d'abord son état à jour.
    queueMicrotask(() => this.rafraichir());
    if (type === 'message.new' && e.channel_id === this.ouverte()) this.marquerLu();
  }

  private rafraichir() { this.version.update((v) => v + 1); }

  private async ajouterCanal(id: string, tour: number) {
    const canal = this.chat!.channel('messaging', id);
    await canal.watch({ presence: true });
    if (tour !== this.tour || this.canaux().some((c) => c.id === id)) return;
    this.ecouter(canal);
    this.canaux.update((liste) => [canal, ...liste]);
  }

  /** Stream regroupe les nouveaux messages avant de publier la liste : on suit cette liste, pas seulement l'événement. */
  private ecouter(canal: Channel) {
    this.abonnements.push(canal.messagePaginator.state.subscribe(() => queueMicrotask(() => this.rafraichir())));
  }

  // ---------- Conversations ----------

  contacts() { return firstValueFrom(this.http.get<Contact[]>(`${API}/contacts`)); }

  async ecrireA(contact: Contact) {
    const tour = this.tour;
    await this.essayer('Impossible d’ouvrir cette conversation. Réessayez.', async () => {
      const { id } = await firstValueFrom(
        this.http.post<{ id: string }>(`${API}/conversations`, { destinataireId: contact.id }));
      if (tour !== this.tour) return;
      if (!this.canaux().some((c) => c.id === id)) await this.ajouterCanal(id, tour);
      this.ouvrir(id);
    });
  }

  ouvrir(id: string | null) {
    this.arreterSaisie();
    this.erreur.set('');
    this.ouverte.set(id);
    this.marquerLu();
  }

  marquerLu() {
    const canal = this.canal();
    if (!canal || !this.fenetreVisible() || document.visibilityState !== 'visible' || !canal.countUnread()) return;
    void canal.markRead().then(() => this.rafraichir()).catch(() => undefined);
  }

  async chargerAnciens() {
    await this.canal()?.messagePaginator.toTail().catch(() => undefined);
    this.rafraichir();
  }

  /** Coupe ou remet le compteur de nouveaux messages de la conversation ouverte. */
  async basculerSourdine() {
    const canal = this.canal();
    if (!canal) return;
    await this.essayer('Réglage impossible pour le moment.', () =>
      canal.muteStatus().muted ? canal.unmute() : canal.mute());
  }

  saisie() { void this.canal()?.keystroke().catch(() => undefined); }
  private arreterSaisie() { void this.canal()?.stopTyping().catch(() => undefined); }

  /** Renvoie `false` si le message n'est pas parti : le texte reste alors dans la zone de saisie. */
  envoyerTexte(texte: string) {
    const canal = this.canal();
    const propre = texte.trim();
    if (!canal || !propre) return Promise.resolve(false);
    this.arreterSaisie();
    return this.essayer('Message non envoyé. Vérifiez votre connexion puis réessayez.',
      () => canal.sendMessage({ message: { text: propre } }));
  }

  envoyerImage(fichier: File) {
    const canal = this.canal();
    if (!canal) return Promise.resolve(false);
    if (!TYPES_IMAGE.includes(fichier.type) || fichier.size > TAILLE_MAX_IMAGE) {
      this.erreur.set('Choisissez une image JPG, PNG, WebP ou GIF de 5 Mo maximum.');
      return Promise.resolve(false);
    }
    return this.essayer('Image non envoyée. Réessayez.', async () => {
      const { file } = await canal.uploadImage({ file: fichier });
      await this.joindre(canal, { type: 'image', image_url: file, custom: {} });
    });
  }

  envoyerVoix(son: Blob, duree: number) {
    const canal = this.canal();
    if (!canal) return Promise.resolve(false);
    const type = son.type.split(';')[0] || 'audio/webm';
    return this.essayer('Message vocal non envoyé. Réessayez.', async () => {
      const { file } = await canal.uploadFile({ file: new File([son], `vocal.${type.split('/')[1]}`, { type }) });
      await this.joindre(canal, { type: 'voiceRecording', asset_url: file, custom: { duree } });
    });
  }

  private joindre(canal: Channel, piece: Attachment) {
    if (!piece.image_url && !piece.asset_url) throw new Error('Envoi refusé');
    return canal.sendMessage({ message: { text: '', attachments: [piece] } });
  }

  private async essayer(message: string, action: () => Promise<unknown>) {
    this.erreur.set('');
    this.envoi.set(true);
    try {
      await action();
      return true;
    } catch {
      this.erreur.set(message);
      return false;
    } finally {
      this.envoi.set(false);
      this.rafraichir();
    }
  }

  // ---------- Mise en forme ----------

  private autre(canal: Channel) {
    return Object.values(canal.state.members).find((m) => m.user_id !== this.moi)?.user;
  }

  /** Heure (ms) de lecture par l'autre membre, 0 si jamais. */
  private lecture(canal: Channel) {
    const id = this.autre(canal)?.id;
    const lu = id ? canal.state.read[id]?.last_read : undefined;
    return lu ? nsToMs(lu) : 0;
  }

  private versConversation(canal: Channel): Conversation {
    const autre = this.autre(canal);
    const dernier = canal.messagePaginator.items?.at(-1);
    const vue = dernier && this.versMessage(dernier);
    // Une frappe plus ancienne que son dernier message est celle de ce message, déjà envoyé.
    const frappe = autre && canal.state.typing[autre.id];
    return {
      id: canal.id!, nom: autre?.name || 'Compte Guidini', role: autre?.custom?.profil ?? '', enLigne: !!autre?.online,
      nonLus: canal.countUnread(), saisie: !!frappe && nsToMs(frappe.created_at) > (vue && !vue.deMoi ? vue.date : 0),
      apercu: vue ? this.resume(vue) : 'Dites bonjour 👋', muette: canal.muteStatus().muted,
      coche: vue?.deMoi ? (this.lecture(canal) >= vue.date ? 'vu' : 'envoye') : null,
      date: vue?.date ?? (canal.data?.created_at ? nsToMs(canal.data.created_at) : 0),
    };
  }

  private resume(m: MessageVue) {
    if (m.appel) return m.appel.etat === 'manque' ? 'Appel manqué' : m.appel.video ? 'Appel vidéo' : 'Appel vocal';
    return m.texte || (m.images.length ? '📷 Photo' : m.voix ? '🎤 Message vocal' : '');
  }

  private versMessage(m: LocalMessage): MessageVue {
    const pieces = m.attachments ?? [];
    const voix = pieces.find((p) => p.type === 'voiceRecording' && fichierStream(p.asset_url));
    return {
      id: m.id, deMoi: m.user?.id === this.moi, auteur: m.user?.name || 'Compte Guidini', texte: m.text ?? '',
      date: nsToMs(m.created_at), appel: m.custom?.appel ?? null,
      images: pieces.filter((p) => p.type === 'image' && fichierStream(p.image_url)).map((p) => p.image_url!),
      voix: voix ? { url: voix.asset_url!, duree: voix.custom?.duree ?? 0 } : null,
    };
  }

  // ---------- Appels ----------

  private appelStream?: Call;
  private nettoyages: (() => void)[] = [];

  private async preparerAppels(session: SessionStream, tour: number) {
    try {
      const { StreamVideoClient } = await import('@stream-io/video-client');
      if (tour !== this.tour) return;
      const video = new StreamVideoClient({
        apiKey: session.cle, user: { id: session.utilisateurId }, tokenProvider: () => this.jetonStream(tour),
        options: { rejectCallWhenBusy: true, logLevel: 'error' },
      });
      this.video = video;
      video.state.calls$.subscribe((appels) => {
        const entrant = appels.find((a) => a.ringing && !a.isCreatedByMe && a.state.callingState === 'ringing');
        if (tour === this.tour && entrant && !this.appelStream) this.suivre(entrant, null);
      });
    } catch { /* La messagerie reste utilisable sans les appels. */ }
  }

  async appeler(video = false) {
    const canal = this.canal();
    if (!canal || this.appelStream || this.appel()) return;
    const nom = this.autre(canal)?.name || 'Compte Guidini';
    const tour = this.tour;
    if (!this.video) return void this.erreur.set('Les appels ne sont pas disponibles pour le moment.');
    this.erreur.set('');
    this.appel.set({ nom, phase: 'sortant', muet: false, debut: 0, video, camera: video });
    if (!await this.microAutorise()) return this.quitterAppel();
    try {
      const { type, id } = await firstValueFrom(
        this.http.post<{ type: string; id: string }>(`${API}/conversations/${canal.id}/appels`, { video }));
      if (tour !== this.tour || !this.appel()) return; // annulé avant de sonner
      const appel = this.video.call(type, id);
      this.suivre(appel, canal);
      await appel.get({ ring: true, video });
    } catch {
      if (tour !== this.tour) return;
      this.quitterAppel();
      this.erreur.set('L’appel n’a pas pu être lancé. Réessayez.');
    }
  }

  async accepter() {
    const appel = this.appelStream;
    if (!appel || this.appel()?.phase !== 'entrant') return;
    this.appel.update((a) => a && { ...a, phase: 'connexion' });
    if (!await this.microAutorise()) return this.raccrocher();
    try {
      await appel.join();
    } catch {
      this.raccrocher();
      this.erreur.set('Connexion à l’appel impossible.');
    }
  }

  /** Raccroche, annule ou refuse selon le moment. */
  raccrocher() {
    const appel = this.appelStream;
    if (!appel) return this.quitterAppel();
    const enCours = appel.state.callingState === 'joined';
    void (enCours ? appel.endCall().catch(() => undefined) : Promise.resolve())
      .then(() => appel.leave(enCours ? {} : { reject: true, reason: appel.isCreatedByMe ? 'cancel' : 'decline' }))
      .catch(() => undefined).finally(() => { if (this.appelStream === appel) this.quitterAppel(); });
  }

  async basculerMicro() {
    const appel = this.appelStream;
    if (!appel) return;
    await appel.microphone.toggle().catch(() => undefined);
    this.appel.update((a) => a && { ...a, muet: appel.microphone.state.status === 'disabled' });
  }

  async basculerCamera() {
    const appel = this.appelStream;
    if (!appel) return;
    await appel.camera.toggle().catch(() => this.erreur.set('La caméra n’est pas disponible.'));
    this.appel.update((a) => a && { ...a, camera: appel.camera.state.status === 'enabled' });
  }

  /** Affiche l'image d'un participant dans un élément vidéo ; renvoie la fonction qui la retire. */
  lierImage(element: HTMLVideoElement, participant: string) {
    return this.appelStream?.bindVideoElement(element, participant, 'videoTrack');
  }

  /** Le micro est indispensable ; sans caméra, l'appel vidéo continue avec le son seul. */
  private async microAutorise() {
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      flux.getTracks().forEach((piste) => piste.stop());
      return true;
    } catch {
      this.erreur.set('Autorisez le micro dans votre navigateur pour appeler.');
      return false;
    }
  }

  /** `canal` : conversation où l'appelant laisse la trace de l'appel ; null pour celui qui le reçoit. */
  private suivre(appel: Call, canal: Channel | null) {
    this.appelStream = appel;
    const video = appel.type === APPEL_VIDEO;
    let debut = 0;
    let seul: ReturnType<typeof setTimeout> | undefined;
    if (!canal) {
      this.appel.set({ nom: appel.state.createdBy?.name || 'Compte Guidini', phase: 'entrant', muet: false, debut: 0,
        video, camera: video });
    }

    const etats = appel.state.callingState$.subscribe((etat) => {
      if (this.appelStream !== appel) return;
      if (etat === 'joining') this.appel.update((a) => a && { ...a, phase: 'connexion' });
      if (etat === 'joined') {
        void appel.microphone.enable().catch(() => this.erreur.set('Votre micro n’a pas pu être activé.'));
        if (video) void appel.camera.enable().catch(() => this.appel.update((a) => a && { ...a, camera: false }));
      }
      if (etat === 'left') {
        this.quitterAppel();
        if (canal) {
          const trace = debut
            ? { etat: 'termine' as const, duree: Math.max(1, Math.round((Date.now() - debut) / 1000)), video }
            : { etat: 'manque' as const, duree: 0, video };
          void canal.sendMessage({ message: { text: '', custom: { appel: trace } } }).catch(() => undefined);
        }
      }
    });

    // Un élément audio par participant distant : c'est lui qui fait entendre la voix.
    const sons = new Map<string, { element: HTMLAudioElement; arreter?: () => void }>();
    const retirer = (id: string) => {
      const son = sons.get(id);
      son?.arreter?.();
      son?.element.remove();
      sons.delete(id);
    };
    const participants = appel.state.remoteParticipants$.subscribe((distants) => {
      const presents = new Set(distants.map((p) => p.sessionId));
      for (const id of [...sons.keys()]) if (!presents.has(id)) retirer(id);
      for (const id of presents) {
        if (sons.has(id)) continue;
        const element = document.body.appendChild(document.createElement('audio'));
        element.autoplay = true;
        element.hidden = true;
        sons.set(id, { element, arreter: appel.bindAudioElement(element, id) });
      }
      const filme = video && distants.find((p) => p.publishedTracks.includes(PISTE_VIDEO));
      this.imageDistante.set(filme ? filme.sessionId : null);
      clearTimeout(seul);
      if (distants.length && !debut) {
        debut = Date.now();
        this.appel.update((a) => a && { ...a, phase: 'en-cours', debut });
      } else if (!distants.length && debut) {
        seul = setTimeout(() => this.raccrocher(), RETOUR_MS);
      }
    });

    const local = appel.state.localParticipant$.subscribe((p) =>
      this.imageLocale.set(video && p?.publishedTracks.includes(PISTE_VIDEO) ? p.sessionId : null));

    this.nettoyages = [
      () => { etats.unsubscribe(); local.unsubscribe(); participants.unsubscribe(); clearTimeout(seul); },
      () => [...sons.keys()].forEach(retirer),
    ];
  }

  private quitterAppel() {
    const appel = this.appelStream;
    this.appelStream = undefined;
    this.nettoyages.splice(0).forEach((nettoyer) => nettoyer());
    this.appel.set(null);
    this.imageDistante.set(null);
    this.imageLocale.set(null);
    if (appel && appel.state.callingState !== 'left') void appel.leave().catch(() => undefined);
  }
}

/** Seuls les fichiers déposés chez Stream sont affichés : une adresse étrangère révélerait l'adresse IP du lecteur. */
export function fichierStream(url: string | undefined) {
  try {
    const { protocol, hostname } = new URL(url ?? '');
    return protocol === 'https:' && /(^|\.)stream-io-cdn\.com$/.test(hostname);
  } catch {
    return false;
  }
}
