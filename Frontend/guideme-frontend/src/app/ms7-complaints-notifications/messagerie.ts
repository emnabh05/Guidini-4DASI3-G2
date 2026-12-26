import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Session } from '../ms1-users/session';
import { Dossier, MessagerieDossiers, TypeDossier } from './messagerie-dossiers';
import { Contact, MessageVue, MessagerieService } from './messagerie.service';

const ROLES: Record<string, string> = {
  ADMIN: 'Administrateur', PRESTATAIRE: 'Agence', TOURISTE: 'Touriste', GUIDE: 'Guide', CHAUFFEUR: 'Chauffeur',
};
/** Grands dessins envoyés en un clic. */
const AUTOCOLLANTS = ['🐪🌴', '🏜️☀️', '🌊🏖️', '✈️🧳', '🚌💨', '📸✨', '🕌🌙', '☕🍯', '🎉🥳', '🙏❤️', '👋😊', '🌅❤️'];
const EMOJIS = [
  { titre: 'Visages', liste: '😀 😃 😄 😁 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😜 🤗 🤔 😐 🙄 😏 😴 😎 🥳 😮 😢 😭 😤 😡 🥺'.split(' ') },
  { titre: 'Gestes', liste: '👍 👎 👌 ✌️ 🤞 🤝 👏 🙌 🙏 💪 👋 👉 ❤️ 🧡 💛 💚 💙 💜 💯 🔥 ⭐ ✨ 🎉 ✅ ❌ ❓'.split(' ') },
  { titre: 'Voyage', liste: '✈️ 🚗 🚌 🚢 🏍️ 🐪 🏜️ 🏖️ 🌊 🏝️ ⛺ 🏕️ 🏨 🏛️ 🕌 🗺️ 📍 🧳 📸 🎫 ☀️ 🌙 🌴 🌅 🍽️ ☕ 🥘 🍉 ⏰'.split(' ') },
];
const SEULEMENT_EMOJIS = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s){1,12}$/u;
const DUREE_MAX_VOIX_S = 120;

interface Ligne extends MessageVue { jour: boolean; debut: boolean; fin: boolean; grand: boolean; }

/** Messagerie flottante : conversations, discussion en temps réel et appel vocal. Chargée à part (voir app.ts). */
@Component({
  selector: 'app-messagerie',
  imports: [DatePipe, FormsModule, MessagerieDossiers],
  templateUrl: './messagerie.html',
  styleUrl: './messagerie.scss',
  host: { '(document:visibilitychange)': 'm.marquerLu()', '(document:keydown.escape)': 'panneau.set(null)', '(document:click)': 'menu.set(null)' },
})
export class Messagerie {
  readonly m = inject(MessagerieService);
  private readonly session = inject(Session);
  private readonly fil = viewChild<ElementRef<HTMLElement>>('fil');
  private readonly champ = viewChild<ElementRef<HTMLTextAreaElement>>('champ');

  readonly palette = EMOJIS;
  readonly autocollants = AUTOCOLLANTS;
  readonly onglet = signal<'tous' | TypeDossier>('tous');
  readonly dossier = signal<Dossier | null>(null);
  readonly menu = signal<'plus' | 'options' | null>(null);
  /** Les réclamations ne concernent ni les guides ni les chauffeurs. */
  readonly avecReclamations = computed(() => ['TOURISTE', 'PRESTATAIRE', 'ADMIN'].includes(this.session.utilisateur()?.role ?? ''));
  readonly estAdmin = computed(() => this.session.utilisateur()?.role === 'ADMIN');
  readonly partage = signal('');
  private readonly videoDistante = viewChild<ElementRef<HTMLVideoElement>>('videoDistante');
  private readonly videoLocale = viewChild<ElementRef<HTMLVideoElement>>('videoLocale');
  readonly texte = signal('');
  readonly panneau = signal<'emojis' | 'autocollants' | null>(null);
  readonly recherche = signal('');
  readonly contacts = signal<Contact[] | null>(null);
  readonly nouveau = signal(false);
  readonly erreurContacts = signal(false);
  readonly image = signal<string | null>(null);
  /** Secondes enregistrées ; null hors enregistrement. */
  readonly enregistrement = signal<number | null>(null);
  readonly maintenant = signal(Date.now());

  readonly compte = computed(() => this.session.utilisateur()?.id ?? null);
  readonly contactsFiltres = computed(() => {
    const mots = sansAccent(this.recherche());
    return (this.contacts() ?? []).filter((c) => sansAccent(c.nom).includes(mots));
  });
  readonly conversationsFiltrees = computed(() => {
    const mots = sansAccent(this.recherche());
    return this.m.conversations().filter((c) => sansAccent(c.nom).includes(mots));
  });
  readonly lignes = computed<Ligne[]>(() => {
    const messages = this.m.messages();
    const suite = (a?: MessageVue, b?: MessageVue) => !!a && !!b && !a.appel && !b.appel && a.deMoi === b.deMoi
      && Math.abs(b.date - a.date) < 5 * 60_000 && jour(a.date) === jour(b.date);
    return messages.map((msg, i) => ({
      ...msg, jour: i === 0 || jour(messages[i - 1].date) !== jour(msg.date), debut: !suite(messages[i - 1], msg),
      fin: !suite(msg, messages[i + 1]), grand: SEULEMENT_EMOJIS.test(msg.texte),
    }));
  });
  readonly dureeAppel = computed(() => {
    const debut = this.m.appel()?.debut;
    return debut ? this.duree(Math.max(0, (this.maintenant() - debut) / 1000)) : '';
  });

  private magnetophone?: MediaRecorder;
  private enPreparation = false;
  private minuterie?: ReturnType<typeof setInterval>;
  private sonnerie?: () => void;

  constructor() {
    effect(() => {
      const compte = this.compte();
      untracked(() => {
        this.annulerVoix();
        this.contacts.set(null);
        this.nouveau.set(false);
        this.dossier.set(null);
        this.onglet.set('tous');
        this.texte.set('');
        void (compte ? this.m.connecter() : this.m.deconnecter());
      });
    });
    // Descendre au dernier message à l'ouverture et à chaque nouveau message.
    let precedent = '';
    effect(() => {
      const fil = this.fil()?.nativeElement;
      const cle = `${this.m.ouverte()}/${this.m.messages().at(-1)?.id}/${!!fil}`;
      if (!fil || cle === precedent) return;
      precedent = cle;
      requestAnimationFrame(() => fil.scrollTo({ top: fil.scrollHeight }));
    });
    effect((nettoyer) => {
      const phase = this.m.appel()?.phase;
      if (phase === 'entrant' || phase === 'sortant') this.sonnerie = sonner(phase === 'entrant');
      const horloge = phase === 'en-cours' ? setInterval(() => this.maintenant.set(Date.now()), 500) : undefined;
      nettoyer(() => { this.sonnerie?.(); this.sonnerie = undefined; clearInterval(horloge); });
    });
    for (const [champ, participant] of [[this.videoDistante, this.m.imageDistante], [this.videoLocale, this.m.imageLocale]] as const) {
      effect((nettoyer) => {
        const element = champ()?.nativeElement;
        const id = participant();
        const retirer = element && id ? this.m.lierImage(element, id) : undefined;
        nettoyer(() => retirer?.());
      });
    }
    inject(DestroyRef).onDestroy(() => { this.annulerVoix(); void this.m.deconnecter(); });
  }

  /** Une photo chargée allonge le fil : on reste en bas si on y était. */
  descendre() {
    const fil = this.fil()?.nativeElement;
    if (fil && fil.scrollHeight - fil.scrollTop - fil.clientHeight < 300) fil.scrollTo({ top: fil.scrollHeight });
  }

  basculer() {
    this.m.fenetreVisible.update((v) => !v);
    this.panneau.set(null);
    if (this.m.fenetreVisible()) this.m.marquerLu(); else this.annulerVoix();
  }

  ouvrir(id: string | null) {
    this.annulerVoix();
    this.texte.set('');
    this.recherche.set('');
    this.panneau.set(null);
    this.nouveau.set(false);
    this.dossier.set(null);
    this.m.ouvrir(id);
    if (id) setTimeout(() => this.champ()?.nativeElement.focus());
  }

  async reessayer() {
    const connexion = this.m.connecter();
    this.m.fenetreVisible.set(true);
    await connexion;
  }

  choisirOnglet(onglet: 'tous' | TypeDossier) {
    this.onglet.set(onglet);
    this.nouveau.set(false);
    this.recherche.set('');
  }

  ouvrirDossier(dossier: Dossier) {
    this.ouvrir(null);
    this.dossier.set(dossier);
  }

  basculerPanneau(panneau: 'emojis' | 'autocollants') { this.panneau.update((p) => p === panneau ? null : panneau); }

  ouvrirMenu(e: Event, menu: 'plus' | 'options') {
    e.stopPropagation();
    this.menu.update((m) => m === menu ? null : menu);
  }

  /** Partage du téléphone s'il existe, sinon copie du lien de la photo. */
  async partager(url: string) {
    try {
      if (navigator.share) return await navigator.share({ url });
      await navigator.clipboard.writeText(url);
      this.partage.set(url);
      setTimeout(() => this.partage.set(''), 2000);
    } catch { /* partage annulé */ }
  }

  async choisirContact() {
    this.recherche.set('');
    this.onglet.set('tous');
    this.nouveau.set(true);
    this.erreurContacts.set(false);
    try {
      this.contacts.set(await this.m.contacts());
    } catch {
      this.erreurContacts.set(true);
    }
  }

  async ecrireA(contact: Contact) {
    await this.m.ecrireA(contact);
    if (this.m.ouverte()) this.ouvrir(this.m.ouverte());
  }

  async envoyer(texte = this.texte()) {
    if (this.m.envoi() || !texte.trim()) return;
    const saisi = texte === this.texte();
    this.panneau.set(null);
    if (saisi) this.texte.set('');
    if (!await this.m.envoyerTexte(texte) && saisi && !this.texte()) this.texte.set(texte);
  }

  surEntree(e: Event) {
    const touche = e as KeyboardEvent;
    if (touche.shiftKey || touche.isComposing) return;
    e.preventDefault();
    void this.envoyer();
  }

  ajouterEmoji(emoji: string) {
    const champ = this.champ()?.nativeElement;
    const debut = champ?.selectionStart ?? this.texte().length;
    const fin = champ?.selectionEnd ?? debut;
    this.texte.update((t) => t.slice(0, debut) + emoji + t.slice(fin));
    setTimeout(() => { champ?.focus(); champ?.setSelectionRange(debut + emoji.length, debut + emoji.length); });
  }

  choisirImage(e: Event) {
    const champ = e.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = '';
    if (fichier) void this.m.envoyerImage(fichier);
  }

  async enregistrer() {
    if (this.magnetophone || this.enPreparation) return;
    this.enPreparation = true;
    try {
      const conversation = this.m.ouverte();
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      const liberer = () => flux.getTracks().forEach((piste) => piste.stop());
      if (conversation !== this.m.ouverte() || !this.m.fenetreVisible()) return liberer();
      const morceaux: Blob[] = [];
      const magnetophone = new MediaRecorder(flux);
      magnetophone.ondataavailable = (d) => morceaux.push(d.data);
      magnetophone.onstop = () => {
        liberer();
        const duree = this.enregistrement();
        const garder = this.magnetophone === magnetophone;
        if (garder) this.finVoix();
        if (garder && duree) void this.m.envoyerVoix(new Blob(morceaux, { type: magnetophone.mimeType }), duree);
      };
      magnetophone.start();
      this.magnetophone = magnetophone;
      this.enregistrement.set(0);
      this.minuterie = setInterval(() => {
        this.enregistrement.update((s) => (s ?? 0) + 1);
        if ((this.enregistrement() ?? 0) >= DUREE_MAX_VOIX_S) this.envoyerVoix();
      }, 1000);
    } catch {
      this.m.erreur.set('Autorisez le micro dans votre navigateur pour enregistrer un message vocal.');
    } finally {
      this.enPreparation = false;
    }
  }

  envoyerVoix() { this.magnetophone?.stop(); }

  annulerVoix() {
    const magnetophone = this.magnetophone;
    this.finVoix();
    if (magnetophone?.state === 'recording') magnetophone.stop();
  }

  private finVoix() {
    clearInterval(this.minuterie);
    this.magnetophone = undefined;
    this.enregistrement.set(null);
  }

  role(code: string) { return ROLES[code] ?? ''; }
  initiales(nom: string) { return nom.split(/\s+/).slice(0, 2).map((mot) => mot[0] ?? '').join('').toUpperCase(); }

  /** 7 → « 7 s », 75 → « 1:15 ». */
  duree(secondes: number) {
    const s = Math.round(secondes);
    return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  quand(date: number) {
    if (!date) return '';
    const jours = Math.round((new Date(jour(Date.now())).getTime() - new Date(jour(date)).getTime()) / 86_400_000);
    if (jours === 0) return new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return jours === 1 ? 'Hier' : new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }

  jourLisible(date: number) {
    if (jour(date) === jour(Date.now())) return 'Aujourd’hui';
    return new Date(date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }
}

const jour = (date: number) => new Date(date).toDateString();
const sansAccent = (texte: string) => texte.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** Sonnerie produite par le navigateur (aucun fichier son). Muette si la page n'a encore reçu aucun clic. */
function sonner(entrant: boolean) {
  if (typeof AudioContext === 'undefined') return () => undefined;
  const audio = new AudioContext();
  const coup = () => {
    [0, .25].slice(0, entrant ? 2 : 1).forEach((retard, i) => {
      const note = audio.createOscillator();
      const volume = audio.createGain();
      const t = audio.currentTime + retard;
      note.frequency.value = entrant ? 660 + i * 220 : 440;
      volume.gain.setValueAtTime(entrant ? .12 : .05, t);
      volume.gain.exponentialRampToValueAtTime(.0001, t + (entrant ? .4 : .9));
      note.connect(volume).connect(audio.destination);
      note.start(t);
      note.stop(t + 1);
    });
  };
  coup();
  const repetition = setInterval(coup, entrant ? 1800 : 3000);
  return () => { clearInterval(repetition); void audio.close(); };
}
