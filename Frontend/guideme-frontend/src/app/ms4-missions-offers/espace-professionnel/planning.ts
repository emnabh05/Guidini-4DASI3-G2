import { ActivatedRoute } from '@angular/router';
import { Component, computed, inject, signal, viewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FullCalendarModule } from '@fullcalendar/angular';
import type { CalendarOptions, EventInput } from '@fullcalendar/core';
import fr from '@fullcalendar/core/locales/fr';
import list from '@fullcalendar/list';
import dayGrid from '@fullcalendar/daygrid';
import interaction from '@fullcalendar/interaction';
import { ApiMs4, Absence, OffreMs4 } from '../api-ms4';
import { MissionsEtat } from './partage/missions-etat';

const couleurs = { RETENUE:'#1256cf', ACCEPTEE:'#906018', EN_NEGOCIATION:'#7641be', EN_ATTENTE:'#cc5800' };
export function decaler(date: string, jours: number) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate()+jours);
  return d.toISOString().slice(0,10);
}
export function joursOccupes(debut: string, fin: string, periodes: {debut:string;fin:string}[]) {
  const jours = new Set<string>();
  for (const p of periodes) {
    for (let d = p.debut < debut ? debut : p.debut; d <= p.fin && d < fin; d = decaler(d,1)) jours.add(d);
  }
  return jours.size;
}

@Component({
  selector:'app-planning',
  imports:[FullCalendarModule, FormsModule],
  templateUrl:'./planning.html',
  styleUrl:'./planning.scss',
})
export class Planning {
  private readonly api = inject(ApiMs4);
  readonly etat = inject(MissionsEtat);
  readonly absences = signal<Absence[]>([]);
  readonly offres = signal<OffreMs4[]>([]);
  readonly vehiculeIndisponible = computed(() => this.offres().some(o => o.vehicule?.disponible === false));
  readonly erreur = signal('');
  readonly attente = signal(false);
  readonly dialogue = viewChild.required<ElementRef<HTMLDialogElement>>('dialogue');
  readonly periode = signal({debut:'',fin:''});
  readonly aujourdHui = new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Tunis'}).format(new Date());
  debut = this.aujourdHui;
  fin = this.aujourdHui;
  motif = 'Congé';
  private readonly dateCible = inject(ActivatedRoute,{optional:true})?.snapshot.queryParamMap.get('date');
  readonly options: CalendarOptions = {
    plugins:[dayGrid, interaction, list], locale:fr, initialDate:this.dateCible && /^\d{4}-\d{2}-\d{2}$/.test(this.dateCible) && Number.isFinite(Date.parse(this.dateCible)) ? this.dateCible : this.aujourdHui,
    initialView:window.innerWidth < 650 ? 'listWeek' : 'dayGridMonth',
    headerToolbar:{left:'prev,next today',center:'title',right:'dayGridMonth,dayGridWeek,dayGridDay,listWeek'},
    buttonText:{today:'Aujourd’hui',month:'Mois',week:'Semaine',day:'Jour',list:'Liste'},
    fixedWeekCount:false, dayMaxEvents:3, height:'auto', selectable:true,
    datesSet: arg => this.periode.set({debut:arg.view.currentStart.toLocaleDateString('sv-SE'),
                                      fin:arg.view.currentEnd.toLocaleDateString('sv-SE')}),
    select: arg => {
      arg.view.calendar.unselect();
      if (arg.startStr >= this.aujourdHui) this.ouvrir(arg.startStr,decaler(arg.endStr,-1));
    },
    eventClick: ({event}) => {
      const ligne = this.etat.invitations().find(m => 'i'+m.invitationId === event.id);
      if (ligne) this.etat.ouvrir(ligne,'details');
      const absence = this.absences().find(a => 'a'+a.id === event.id);
      if (absence) void this.retirer(absence);
    },
  };
  readonly invitations = computed(() => this.etat.invitations().flatMap(ligne => {
    const i = ligne.invitation;
    if (!i || !(i.statut in couleurs) || i.mission.statut === 'ANNULEE' ||
        (i.statut !== 'RETENUE' && this.etat.delai.expiree(i))) return [];
    return [{i, debut:i.mission.dateDebut, fin:i.mission.dateFin}];
  }));
  readonly evenements = computed<EventInput[]>(() => [
    ...this.invitations().map(({i,debut,fin}) => ({
      id:'i'+i.id, title:i.mission.titre, start:debut, end:decaler(fin,1),
      color:i.mission.statut === 'TERMINEE' ? '#68738c' : couleurs[i.statut as keyof typeof couleurs],
    })),
    ...this.absences().map(a => ({id:'a'+a.id,title:a.motif,start:a.debut,end:decaler(a.fin,1),color:'#ce354e'})),
    ...this.offres().filter(o => o.statut === 'PUBLIEE' && o.vehicule?.disponible !== false).map(o => ({
      title:o.services, start:o.disponibleDu,end:decaler(o.disponibleAu,1),display:'background',color:'#86e2b0'
    })),
  ]);
  readonly bilan = computed(() => {
    const {debut,fin} = this.periode();
    const liste = this.invitations().filter(x => x.debut < fin && x.fin >= debut && x.i.mission.statut !== 'TERMINEE');
    const missions = liste.filter(x => x.i.statut === 'RETENUE');
    const total = debut ? (Date.parse(fin)-Date.parse(debut))/86400000 : 0;
    return {libres:total-joursOccupes(debut,fin,[...missions,...this.absences()]), missions:missions.length,
      attente:liste.length-missions.length, absents:joursOccupes(debut,fin,this.absences())};
  });

  constructor() { void this.charger(); }

  async charger() {
    this.attente.set(true);
    this.erreur.set('');
    try {
      const [absences,offres] = await Promise.all([this.api.absences(),this.api.offres()]);
      this.absences.set(absences);
      this.offres.set(offres);
    } catch { this.erreur.set('Impossible de charger le planning.'); }
    finally { this.attente.set(false); }
  }

  ouvrir(debut=this.aujourdHui,fin=debut) {
    if (this.attente()) return;
    this.debut=debut;
    this.fin=fin;
    this.erreur.set('');
    this.dialogue().nativeElement.showModal();
  }

  async enregistrer() {
    if (this.attente()) return;
    this.attente.set(true);
    try {
      await this.api.ajouterAbsence({debut:this.debut,fin:this.fin,motif:this.motif});
      this.dialogue().nativeElement.close();
      await Promise.all([this.charger(),this.etat.charger()]);
    } catch (e) {
      this.erreur.set((e as {error?:{detail?:string}}).error?.detail || 'Enregistrement impossible.');
    } finally { this.attente.set(false); }
  }

  async retirer(a: Absence) {
    if (this.attente() || !confirm('Supprimer cette indisponibilité ? Les invitations clôturées ne seront pas réactivées.')) return;
    this.attente.set(true);
    try {
      await this.api.retirerAbsence(a.id);
      await this.charger();
    } catch { this.erreur.set('Suppression impossible.'); }
    finally { this.attente.set(false); }
  }
}
