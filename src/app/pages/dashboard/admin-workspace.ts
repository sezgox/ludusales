import { FormsModule } from '@angular/forms';
import { FileDrop } from '../../components/game-visuals/file-drop';
import { RichTextEditor } from '../../components/rich-text-editor/rich-text-editor';
import { PersonAvatar, gameIcons } from '../../components/game-visuals/game-visuals';
import { DatePipe, DecimalPipe, NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AdminApiService } from '../../services/admin-api.service';
import { AuthService } from '../../services/auth.service';
import { GamificationApiService } from '../../services/gamification-api.service';
import { ChallengeDataService } from '../../services/challenge-data.service';
import { RankingExcelImportService } from '../../services/ranking-excel-import.service';
import { ImageProcessingService } from '../../services/image-processing.service';
import { apiErrorMessage } from '../../services/api-error';
import type { AdminDocument, AdminPrize, CompanySummary, Team } from '../../models/admin';
import {
  badgeConditions,
  missionTemplates,
  rarityPoints,
  standardBadges,
} from '../../models/admin';
import { missionLabels, rarityLabels } from '../../models/challenge';
import type {
  Badge,
  ChallengeMember,
  ChallengeSettings,
  MasterInput,
  MasterPreview,
  Mission,
} from '../../models/challenge';
import type {
  Gamification,
  GamificationDetail,
  RankingPublication,
} from '../../models/gamification';
import { ChallengePortal } from '../challenge-portal/challenge-portal';
import { PortalPreview } from './portal-preview';
import { LucideDynamicIcon, LucideBuilding2, LucideBookOpen, LucideUsers, LucideAward, LucideTarget, LucideGift, LucideUpload, LucideSettings, provideLucideIcons } from '@lucide/angular';

@Directive({ selector: 'dialog[adminModal]' })
class AdminModal {
  constructor() {
    const element = inject<ElementRef<HTMLDialogElement>>(ElementRef);
    afterNextRender(() => element.nativeElement.showModal());
  }
}
const sections = [
  ['empresas', 'Empresas', 'building-2'],
  ['reto', 'Configurar reto', 'book-open'],
  ['participantes', 'Participantes', 'users'],
  ['insignias', 'Insignias', 'award'],
  ['misiones', 'Misiones', 'target'],
  ['premios', 'Premios', 'gift'],
  ['datos', 'Subir datos', 'upload'],
  ['ajustes', 'Acceso y privacidad', 'settings'],
] as const;
type Collection = 'metrics' | 'rules' | 'minimums' | 'badges' | 'missions' | 'milestones';
@Component({
  selector: 'app-admin-workspace',
  imports: [
    FileDrop, FormsModule, RichTextEditor, PersonAvatar, LucideDynamicIcon,
    ChallengePortal,
    AdminModal,
    RouterLink,
    DatePipe,
    DecimalPipe,
    NgOptimizedImage,
    PortalPreview,
  ],
  templateUrl: './admin-workspace.html',
  styleUrl: './admin-workspace.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers:[provideLucideIcons(...gameIcons, LucideBuilding2,LucideBookOpen,LucideUsers,LucideAward,LucideTarget,LucideGift,LucideUpload,LucideSettings)],
})
export class AdminWorkspace {
  private readonly admin = inject(AdminApiService);
  private readonly api = inject(GamificationApiService);
  private readonly data = inject(ChallengeDataService);
  private readonly auth = inject(AuthService);
  private readonly excel = inject(RankingExcelImportService);
  private readonly images = inject(ImageProcessingService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly sections = sections;
  readonly section = (this.route.snapshot.data['adminSection'] as string) ?? 'empresas';
  readonly title = sections.find((s) => s[0] === this.section)?.[1] ?? 'Vista previa';
  readonly companies = signal<CompanySummary[]>([]);
  readonly showNewCompany=signal(false);
  readonly activeCompanyCount=computed(()=>this.companies().filter(c=>c.challengeStatus==='active').length);
  readonly participantCount=computed(()=>this.companies().reduce((n,c)=>n+c.people,0));
  readonly mobileSections=new Set(['empresas','reto','insignias','misiones','datos']);
  statusLabel(status:string|null|undefined){return status==='active'?'Activo':status==='draft'?'Borrador':status==='closed'||status==='inactive'?'Finalizado':'Sin reto';}
  readonly companyId = signal('');
  readonly challenges = signal<Gamification[]>([]);
  readonly challengeId = signal('');
  readonly portalSnapshot = signal<GamificationDetail | null>(null);
  readonly previewCompany = computed(() => {
    const c = this.company();
    return c ? { public_id: c.public_id, name: c.name } : null;
  });
  readonly portalDraft = computed(() => {
    const d = this.viewDocument(),
      snapshot = this.portalSnapshot();
    if (!d || !snapshot) return null;
    return {
      ...snapshot,
      ...d.general,
      imageUrl: d.coverKey ? this.media(d.coverKey) : null,
      challengeInfo: { ...d.settings,metrics:d.settings.metrics,projection:snapshot.challengeInfo?.projection??null },
    };
  });
  readonly detail = signal<GamificationDetail | null>(null);
  readonly document = signal<AdminDocument | null>(null);
  readonly editorDocument=signal<AdminDocument|null>(null);
  readonly viewDocument=computed(()=>this.editorDocument()??this.document());
  readonly editorNew=signal(false);
  readonly showParticipant=signal(false);
  readonly rarityPoints=rarityPoints;
  readonly teams = signal<Team[]>([]);
  readonly members = signal<ChallengeMember[]>([]);
  readonly history = signal<RankingPublication[]>([]);
  readonly revision = signal('');
  readonly publishedRevision = signal<string | null>(null);
  readonly error = signal('');
  readonly feedback = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly saveStatus = signal('');
  readonly dirty = signal(false);
  readonly step = signal(0);
  readonly editing = signal<{ kind: 'badges' | 'missions' | 'prizes'; index: number } | null>(null);
  readonly company = computed(() => this.companies().find((c) => c.public_id === this.companyId()));
  readonly sectionStat=computed(()=>{
    const d=this.document(),today=new Date().toISOString().slice(0,10);
    switch(this.section){
      case 'reto':return {value:this.steps.filter((_,i)=>this.stepComplete(i)).length+'/6',label:'pasos configurados'};
      case 'participantes':return {value:this.members().filter(m=>m.active).length,label:'personas activas'};
      case 'insignias':return {value:d?.settings.badges.filter(b=>b.active).length??0,label:'insignias activas'};
      case 'misiones':return {value:d?.settings.missions.filter(m=>m.start<=today&&m.end>=today).length??0,label:'misiones en juego'};
      case 'premios':return {value:d?.prizes.filter(p=>p.active!==false).length??0,label:'premios activos'};
      case 'datos':return {value:this.sheet()?.rows.length??0,label:'filas del archivo'};
      default:return {value:this.statusLabel(this.challenge()?.status),label:'estado del reto'};
    }
  });
  readonly challenge = computed(() =>
    this.challenges().find((c) => c.publicId === this.challengeId()),
  );
  readonly query = computed(() => ({
    company: this.companyId(),
    gamification: this.challengeId(),
  }));
  readonly badgeConditions = badgeConditions;
  readonly rarityLabels = rarityLabels;
  readonly rarities = Object.keys(rarityPoints) as Badge['rarity'][];
  readonly missionLabels = missionLabels;
  readonly missionKinds = ['first', 'most', 'all', 'collective', 'zones'] as const;
  readonly icons = [
    'award',
    'zap',
    'flag',
    'flame',
    'rocket',
    'trending-up',
    'trophy',
    'crown',
    'check',
    'smile',
    'gem',
    'star',
    'target',
    'shield-check',
    'users',
    'swords',
    'clock',
  ];
  readonly pages = [
    ['misiones', 'Misiones'],
    ['insignias', 'Insignias'],
    ['premios', 'Premios'],
    ['historico', 'Histórico'],
  ] as const;
  readonly portalUrl = globalThis.location?.origin + '/login';
  readonly uploadSteps = ['Subir', 'Mapear', 'Comprobar', 'Vista previa', 'Publicar'];
  readonly previousStep = (n: number) => Math.max(0, n - 1);
  readonly nextStep = (n: number) => Math.min(5, n + 1);
  readonly steps = [
    'Datos generales',
    'Portada',
    'Tipo de ranking',
    'Meta colectiva',
    'Reglas de puntos',
    'Mínimos y desempate',
  ];
  readonly weekdays = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  readonly missionCalendar = computed(() => {
    const groups = new Map<string, Array<{ mission: Mission; index: number }>>();
    for (const [index, mission] of (this.viewDocument()?.settings.missions ?? []).entries()) {
      const date = new Date(mission.start + 'T12:00:00Z');
      if (!Number.isFinite(date.getTime())) continue;
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      const key = date.toISOString().slice(0, 10);
      groups.set(key, [...(groups.get(key) ?? []), { mission, index }]);
    }
    return [...groups]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([start, missions]) => ({ start, missions }));
  });
  readonly templates = computed(() =>
    missionTemplates(this.viewDocument()?.general.startAt ?? '', this.viewDocument()?.general.endAt ?? ''),
  );
  readonly accessCode = signal('');
  readonly tvLink = signal('');
  readonly manualParticipant=signal('');
  readonly uploadStep = signal(0);
  readonly file = signal<File | null>(null);
  readonly sheet = signal<MasterInput | null>(null);
  readonly mode = signal<'accumulated' | 'period'>('accumulated');
  readonly allowDecreases = signal(false);
  readonly mappings = signal<Record<string, string>>({});
  readonly importErrors = signal<string[]>([]);
  readonly warnings = signal<string[]>([]);
  readonly preview = signal<MasterPreview | null>(null);
  readonly publishedSettings = signal<ChallengeSettings | null>(null);
  readonly previewNews = computed(() => {
    const settings=this.publishedSettings();
    const hidden=new Set(settings?.hiddenMetrics??[]);
    return (this.preview()?.projection.news??[]).filter(item=>
      !(item.metric&&hidden.has(item.metric)) &&
      !(item.missionId&&settings?.missions.some(m=>m.id===item.missionId&&hidden.has(m.metric))) &&
      !(item.badgeId&&settings?.badges.some(b=>b.id===item.badgeId&&hidden.has(b.metric))),
    );
  });
  readonly saveMapping = signal(true);
  readonly participant = signal({
    code: '',
    fullName: '',
    zone: '',
    teamId: '',
    role: 'Comercial',
    active: true,
  });
  readonly team = signal<Team>({ id: '', name: '', color: '#1e7a3c' });
  private timer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> | null = null;
  private conflict = false;
  private generation = 0;
  constructor() {
    void this.load();
    inject(DestroyRef).onDestroy(() => {
      if (this.timer) clearTimeout(this.timer);
    });
  }
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  checked(event: Event) {
    return (event.target as HTMLInputElement).checked;
  }
  number(event: Event) {
    return Number(this.value(event));
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const companies = await firstValueFrom(this.admin.companies());
      this.companies.set(companies);
      const requested =
        this.route.snapshot.queryParamMap.get('company') ??
        this.route.snapshot.paramMap.get('companyPublicId');
      const company = companies.find((c) => c.public_id === requested) ?? companies[0];
      if (company)
        await this.loadCompany(
          company.public_id,
          this.route.snapshot.queryParamMap.get('gamification'),
        );
    } catch (e) {
      this.error.set(apiErrorMessage(e, 'No se pudo cargar el admin.'));
    } finally {
      this.loading.set(false);
    }
  }
  async loadCompany(id: string, requested: string | null = null) {
    await this.flush();
    this.companyId.set(id);
    this.document.set(null);
    this.detail.set(null);
    const [list, teams, profile] = await Promise.all([
      firstValueFrom(this.api.list(id)),
      firstValueFrom(this.admin.teams(id)),
      firstValueFrom(this.admin.profile(id)),
    ]);
    this.challenges.set(list.gamifications);
    this.teams.set(teams);
    this.mappings.set(profile.columns);
    const challenge =
      list.gamifications.find((c) => c.publicId === requested) ??
      list.gamifications.find((c) => c.status === 'active') ??
      list.gamifications[0];
    if (challenge) await this.loadChallenge(challenge.publicId);
    else this.challengeId.set('');
  }
  async selectCompany(event: Event) {
    await this.run(() => this.loadCompany(this.value(event)));
  }
  async selectChallenge(event: Event) {
    if (this.value(event) === 'new') await this.newChallenge();
    else await this.run(() => this.loadChallenge(this.value(event)));
  }
  async loadChallenge(id: string) {
    await this.flush();
    this.challengeId.set(id);
    this.editorDocument.set(null);this.editing.set(null);
    try {this.tvLink.set(globalThis.sessionStorage?.getItem('ludus-tv-'+id)??'');}catch{this.tvLink.set('');}
    this.conflict = false;
    this.preview.set(null);
    this.file.set(null);
    this.uploadStep.set(0);
    const [draft, detail, members, history, settings] = await Promise.all([
      firstValueFrom(this.admin.draft(id)),
      firstValueFrom(this.api.detail(this.companyId(), id)),
      firstValueFrom(this.data.members(id)),
      firstValueFrom(this.api.rankingPublications(id)),
      firstValueFrom(this.data.settings(id)),
    ]);
    this.portalSnapshot.set(
      (await firstValueFrom(this.api.detail(this.companyId(), id, true))).gamification,
    );
    this.document.set(draft.document);
    this.revision.set(draft.revision);
    this.publishedRevision.set(draft.publishedRevision);
    this.detail.set(detail.gamification);
    this.members.set(members);
    this.history.set(history);
    this.publishedSettings.set(settings);
    this.mode.set(settings.mode);
    this.dirty.set(false);
    this.saveStatus.set('Borrador guardado');
  }
  change(next: AdminDocument) {
    if(this.editorDocument()){this.editorDocument.set(next);return;}
    this.document.set(next);
    this.generation++;
    this.dirty.set(true);
    this.saveStatus.set('Cambios pendientes');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.flush().catch(() => {});
    }, 700);
  }
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.saving) {
      await this.saving;
      if (this.dirty()) return this.flush();
      return;
    }
    if (!this.dirty() || !this.document()) return;
    if (this.conflict) throw Error('Recarga para resolver el conflicto del borrador.');
    const document = this.document()!;
    const generation = this.generation;
    const id = this.challengeId();
    this.saveStatus.set('Guardando…');
    this.saving = (async () => {
      try {
        const result = await firstValueFrom(this.admin.save(id, document, this.revision()));
        this.revision.set(result.revision);
        if (generation === this.generation) this.dirty.set(false);
        this.saveStatus.set(this.dirty() ? 'Cambios pendientes' : 'Borrador guardado');
      } catch (e) {
        this.saveStatus.set('Error al guardar');
        this.error.set(apiErrorMessage(e, 'No se pudo guardar el borrador.'));
        this.conflict = true;
        throw e;
      } finally {
        this.saving = null;
      }
    })();
    await this.saving;
    if (this.dirty()) await this.flush();
  }
  setGeneral(key: string, event: Event, numeric = false) {
    const d = this.viewDocument();
    if (d)
      this.change({
        ...d,
        general: {
          ...d.general,
          [key]:
            (event.target as HTMLInputElement).type === 'checkbox'
              ? this.checked(event)
              : numeric
                ? this.number(event)
                : this.value(event),
        },
      });
  }
  setSetting(key: string, value: unknown) {
    const d = this.viewDocument();
    if (d) this.change({ ...d, settings: { ...d.settings, [key]: value } });
  }
  setMode(mode: 'individual' | 'teams' | 'both') {
    const d = this.viewDocument();
    if (d)
      this.change({
        ...d,
        settings: { ...d.settings, rankingMode: mode, showTeams: mode !== 'individual' },
      });
  }
  togglePage(page: string, checked: boolean) {
    const pages = this.viewDocument()?.settings.enabledPages ?? [];
    this.setSetting('enabledPages', checked ? [...pages, page] : pages.filter((p) => p !== page));
  }
  toggleDay(day: number) {
    const days = this.viewDocument()?.settings.updateDays ?? [];
    this.setSetting(
      'updateDays',
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day],
    );
  }
  edit(collection: Collection, index: number, key: string, event: Event, numeric = false) {
    const d = this.viewDocument();
    if (!d) return;
    let value: unknown = numeric
      ? key === 'multiplier' && this.value(event) === ''
        ? null
        : this.number(event)
      : this.value(event);
    if ((event.target as HTMLInputElement).type === 'checkbox') value = this.checked(event);
    const list = (d.settings[collection] ?? []).map((item, i) =>
      i === index
        ? {
            ...item,
            [key]: value,
            ...(key === 'rarity' ? { points: rarityPoints[value as Badge['rarity']] } : {}),
          }
        : item,
    );
    this.change({ ...d, settings: { ...d.settings, [collection]: list } });
  }
  remove(collection: Collection, index: number) {
    const d = this.viewDocument();
    if (d)
      this.change({
        ...d,
        settings: {
          ...d.settings,
          [collection]: (d.settings[collection] ?? []).filter((_, i) => i !== index),
        },
      });
  }
  add(collection: Collection) {
    if(collection==='badges'||collection==='missions')this.beginPanel();
    const d = this.viewDocument();
    if (!d) return;
    const id = crypto.randomUUID();
    const item = {
      metrics: {
        key: 'metrica_' + (d.settings.metrics.length + 1),
        label: 'Nueva métrica',
        kind: 'sum',
        integer: true,
      },
      rules: {
        metric: d.settings.metrics[0]?.key ?? '',
        label: 'Nueva regla',
        rate: 1,
        multiplier: null,
      },
      minimums: {
        metric: d.settings.metrics[0]?.key ?? '',
        operator: '>=',
        value: 1,
        label: 'Mínimo pendiente',
      },
      milestones: { id, percentage: 100, points: 0, reward: '' },
      badges: {
        id,
        title: 'Nueva insignia',
        description: 'Cómo se consigue',
        rarity: 'common',
        points: 5,
        rule: 'points',
        metric: '',
        threshold: 100,
        icon: 'award',
        active: true,
      },
      missions: {
        id,
        title: 'Nueva misión',
        description: 'Objetivo de la misión',
        kind: 'all',
        metric: d.settings.metrics[0]?.key ?? 'puntos',
        threshold: 1,
        start: d.general.startAt,
        end: d.general.endAt,
        reward: 5,
        featured: true,
      },
    }[collection];
    this.change({
      ...d,
      settings: { ...d.settings, [collection]: [...(d.settings[collection] ?? []), item] },
    });
    if (collection === 'badges' || collection === 'missions')
      this.editing.set({ kind: collection, index: (d.settings[collection] ?? []).length });
  }
  addTemplate(index: number) {
    if(!this.editorDocument())this.beginPanel();
    const d = this.viewDocument();
    if (!d) return;
    this.ensureStandardMetrics();
    const current = this.viewDocument()!;
    this.change({
      ...current,
      settings: {
        ...current.settings,
        missions: [...current.settings.missions, this.templates()[index]],
      },
    });
    this.editing.set({ kind: 'missions', index: d.settings.missions.length });
  }
  ensureStandardMetrics() {
    const d = this.viewDocument();
    if (!d) return;
    const all = [
      ['ventas_cerradas', 'Ventas cerradas', 'sum'],
      ['ventas_estrategicas', 'Producto estratégico', 'sum'],
      ['encuestas_5_estrellas', 'Encuestas cinco estrellas', 'sum'],
      ['satisfaccion_media', 'Satisfacción', 'latest'],
      ['importe_vendido', 'Importe vendido', 'sum'],
      ['venta_maxima', 'Venta máxima', 'max'],
    ] as const;
    this.change({
      ...d,
      settings: {
        ...d.settings,
        metrics: [
          ...d.settings.metrics,
          ...all
            .filter(([key]) => !d.settings.metrics.some((m) => m.key === key))
            .map(([key, label, kind]) => ({
              key,
              label,
              kind,
              integer: !['satisfaccion_media', 'importe_vendido', 'venta_maxima'].includes(key),
            })),
        ],
      },
    });
  }
  loadPack() {
    this.ensureStandardMetrics();
    const d = this.viewDocument()!;
    this.change({
      ...d,
      settings: {
        ...d.settings,
        badges: [
          ...d.settings.badges,
          ...standardBadges().filter((b) => !d.settings.badges.some((old) => old.id === b.id)),
        ],
      },
    });
  }
  moveTie(index: number, direction: number) {
    const list = [...(this.viewDocument()?.settings.tieBreakers ?? [])];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.setSetting('tieBreakers', list);
  }
  addTie(event: Event) {
    const key = this.value(event);
    if (key && !this.viewDocument()?.settings.tieBreakers.includes(key))
      this.setSetting('tieBreakers', [...(this.viewDocument()?.settings.tieBreakers ?? []), key]);
  }
  removeTie(index: number) {
    this.setSetting(
      'tieBreakers',
      this.viewDocument()?.settings.tieBreakers.filter((_, i) => i !== index),
    );
  }
  beginPanel():void {
    const d=this.document();if(!d)return;
    this.manualParticipant.set('');
    this.editorDocument.set(structuredClone(d));this.editorNew.set(true);
  }
  openEditor(kind:'badges'|'missions'|'prizes',index:number):void {
    this.beginPanel();this.editorNew.set(false);this.editing.set({kind,index});
  }
  cancelEditor():void {
    if(this.busy())return;
    this.editorDocument.set(null);this.editing.set(null);this.editorNew.set(false);
  }
  setDescription(value:string):void {const d=this.viewDocument();if(d)this.change({...d,general:{...d.general,description:value}});}
  setEditorValue(kind:'badges'|'missions',index:number,key:string,value:string):void {
    this.edit(kind,index,key,{target:{value}} as unknown as Event);
  }
  setMissionChoice(index:number,value:string):void {this.setMissionKind(index,{target:{value}} as unknown as Event);}
  async closeEditor() {
    await this.run(async () => {
      const next=this.editorDocument();if(!next)return;
      this.editorDocument.set(null);this.editing.set(null);this.editorNew.set(false);this.change(next);
      await this.flush();
    });
  }
  async deleteEditor():Promise<void>{
    const editor=this.editing();if(!editor||this.editorNew())return;
    if(!confirm('¿Eliminar este elemento definitivamente? Si ha concedido puntos, se recalcularán en la próxima publicación.'))return;
    if(editor.kind==='prizes'){
      const p=this.viewDocument()?.prizes[editor.index];
      if(p?.kind==='position'&&(p.rankingPosition??4)<=3){this.feedback.set('Los tres premios del podio son obligatorios. Puedes editarlos.');return;}
      const d=this.viewDocument();if(d)this.change({...d,prizes:d.prizes.filter((_,i)=>i!==editor.index)});
    }else this.remove(editor.kind,editor.index);
    await this.closeEditor();
  }
  async copy(value:string):Promise<void>{try{await navigator.clipboard.writeText(value);this.feedback.set('Copiado al portapapeles.');}catch{this.error.set('No se pudo copiar. Selecciona el texto y cópialo manualmente.');}}
  stepComplete(index:number):boolean {
    const d=this.document();if(!d)return false;
    return [!!(d.general.title&&d.general.startAt&&d.general.endAt),!!d.coverKey,!!d.settings.rankingMode,Number(d.general.goal)>0,d.settings.rules.length>0,d.settings.minimums.length>0][index]??false;
  }
  teamCount(id:string):number{return this.members().filter(m=>m.teamId===id&&m.active).length;}
  async updateMember(member:ChallengeMember,key:'teamId'|'active',event:Event):Promise<void>{
    await this.run(async()=>{const team=this.teams().find(t=>t.id===this.value(event));this.members.set(await firstValueFrom(this.data.saveMember(this.challengeId(),{...member,...(key==='active'?{active:this.checked(event)}:{teamId:team?.id??'',zone:team?.name??''})})));this.invalidate();});
  }
  useTemplate(index:number):void {
    const editor=this.editing();if(!editor||editor.kind!=='missions')return;
    this.ensureStandardMetrics();
    const d=this.viewDocument();if(!d)return;
    const previous=d.settings.missions[editor.index],template=this.templates()[index];
    this.change({...d,settings:{...d.settings,missions:d.settings.missions.map((m,i)=>i===editor.index?{...template,id:previous.id}:m)}});
  }
  async duplicateChallenge():Promise<void>{
    const source=this.document();if(!source)return;
    const originalId=this.challengeId(),copy=structuredClone(source);await this.newChallenge();
    if(this.error()||!this.document()||this.challengeId()===originalId)return;
    copy.general.title+=' · Copia';
    copy.settings.badges=copy.settings.badges.map(b=>({...b,id:crypto.randomUUID()}));
    copy.settings.missions=copy.settings.missions.map(m=>({...m,id:crypto.randomUUID()}));
    copy.settings.milestones=copy.settings.milestones?.map(m=>({...m,id:crypto.randomUUID()}));
    copy.prizes=copy.prizes.map(p=>({...p,publicId:crypto.randomUUID()}));
    await this.run(async()=>{
      const copied=new Map<string,string>();
      const copyImage=async(key:string|null|undefined)=>{
        if(!key)return null;if(copied.has(key))return copied.get(key)!;
        const response=await fetch(this.media(key),{credentials:'include'});
        if(!response.ok)throw Error('No se pudo copiar la imagen. El nuevo reto sigue como borrador.');
        const image=await firstValueFrom(this.admin.image(this.challengeId(),await response.blob()));copied.set(key,image.key);return image.key;
      };
      copy.coverKey=await copyImage(copy.coverKey);
      for(const b of copy.settings.badges)if(b.imageKey)b.imageKey=(await copyImage(b.imageKey))!;
      for(const p of copy.prizes)p.pictureKey=await copyImage(p.pictureKey);
      this.change(copy);await this.flush();this.feedback.set('Reto duplicado como borrador, sin resultados ni concesiones.');
    });
  }
  async publish() {
    await this.run(async () => {
      await this.flush();
      const result = await firstValueFrom(this.admin.publish(this.challengeId(), this.revision()));
      this.revision.set(result.revision);
      this.publishedRevision.set(result.revision);
      this.feedback.set(
        'Configuración publicada. Los puntos se recalcularán con la próxima subida.',
      );
      await this.refresh();
    });
  }
  async refresh() {
    const [list, detail, settings, history] = await Promise.all([
      firstValueFrom(this.api.list(this.companyId())),
      firstValueFrom(this.api.detail(this.companyId(), this.challengeId())),
      firstValueFrom(this.data.settings(this.challengeId())),
      firstValueFrom(this.api.rankingPublications(this.challengeId())),
    ]);
    this.challenges.set(list.gamifications);
    this.detail.set(detail.gamification);
    this.publishedSettings.set(settings);
    this.history.set(history);
    this.preview.set(null);
  }
  async newChallenge() {
    await this.run(async () => {
      await this.flush();
      const start = new Date().toISOString().slice(0, 10);
      const end = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      const result = await firstValueFrom(
        this.api.create(this.companyId(), {
          title: 'Nuevo reto',
          description: 'Configura el reto de tu equipo.',
          startAt: start,
          endAt: end,
          goal: null,
          goalUnit: null,
          valuePrecision: 0,
          rankingUnit: 'pts',
          tvEnabled: false,
        }),
      );
      this.challenges.update((c) => [result.gamification, ...c]);
      await this.loadChallenge(result.gamification.publicId);
      const draft = this.viewDocument();
      if (draft && !draft.prizes.length) this.change({ ...draft, prizes: [1, 2, 3].map(position => ({
        publicId: crypto.randomUUID(), name: `Premio ${position}.º puesto`, kind: 'position' as const,
        rankingPosition: position, description: '', parameter: '', estimatedValue: null, pictureKey: null,
      })) });
      await this.router.navigate(['/admin/reto'], { queryParams: this.query() });
    });
  }
  async createCompany(name: HTMLInputElement, email: HTMLInputElement, code: HTMLInputElement) {
    await this.run(async () => {
      const result = await firstValueFrom(
        this.auth.createCompanyAccount({
          companyName: name.value,
          accountName: name.value,
          email: email.value || null,
          accessCode: code.value,
        }),
      );
      this.companies.set(await firstValueFrom(this.admin.companies()));
      await this.loadCompany(result.company.public_id);
      name.value = '';
      email.value = '';
      code.value = '';
      this.feedback.set('Empresa creada.');
      this.showNewCompany.set(false);
    });
  }
  async updateCompany(name: HTMLInputElement, email: HTMLInputElement) {
    await this.run(async () => {
      await firstValueFrom(
        this.auth.updateCompany(this.companyId(), { name: name.value, email: email.value || null }),
      );
      this.companies.set(await firstValueFrom(this.admin.companies()));
      this.feedback.set('Empresa actualizada.');
    });
  }
  async uploadImage(event: Event, target: 'cover' | 'badge' | 'prize', index = 0) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    await this.run(async () => {
      const result = await firstValueFrom(
        this.admin.image(this.challengeId(), await this.images.toUploadableWebp(file)),
      );
      const d = this.viewDocument()!;
      if (target === 'cover') this.change({ ...d, coverKey: result.key });
      else if (target === 'badge')
        this.change({
          ...d,
          settings: {
            ...d.settings,
            badges: d.settings.badges.map((b, i) =>
              i === index ? { ...b, imageKey: result.key } : b,
            ),
          },
        });
      else
        this.change({
          ...d,
          prizes: d.prizes.map((p, i) => (i === index ? { ...p, pictureKey: result.key } : p)),
        });
    });
    input.value = '';
  }
  media(key: string) {
    return this.admin.media(key);
  }
  editParticipant(member: ChallengeMember) {
    this.showParticipant.set(true);
    this.participant.set({
      code: member.code,
      fullName: member.fullName,
      zone: member.zone,
      teamId: member.teamId ?? '',
      role: member.role ?? 'Comercial',
      active: member.active,
    });
  }
  setParticipant(key: string, event: Event) {
    this.participant.update((p) => ({
      ...p,
      [key]: key === 'active' ? this.checked(event) : this.value(event),
    }));
  }
  async saveParticipant() {
    await this.run(async () => {
      this.members.set(
        await firstValueFrom(this.data.saveMember(this.challengeId(), this.participant())),
      );
      this.participant.set({
        code: '',
        fullName: '',
        zone: '',
        teamId: '',
        role: 'Comercial',
        active: true,
      });
      this.invalidate();this.showParticipant.set(false);
    });
  }
  async importParticipants(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    await this.run(async () => {
      const sheet = await this.excel.parseMaster(file);
      for (const row of sheet.rows) {
        const code = String(row['id_participante'] ?? row['participantCode'] ?? '');
        const fullName = String(row['nombre'] ?? row['fullName'] ?? '');
        const zone = String(row['zona_equipo'] ?? '');
        if (!code || !fullName) throw Error('El Excel requiere id_participante y nombre.');
        const team = this.teams().find((t) => t.name === zone);
        this.members.set(
          await firstValueFrom(
            this.data.saveMember(this.challengeId(), {
              code,
              fullName,
              zone,
              active: true,
              teamId: team?.id,
              role: String(row['rol'] ?? 'Comercial'),
            }),
          ),
        );
      }
      this.feedback.set('Participantes importados.');
      this.showParticipant.set(false);
      this.invalidate();
    });
  }
  setTeam(key: string, event: Event) {
    this.team.update((t) => ({ ...t, [key]: this.value(event) }));
  }
  async saveTeam() {
    await this.run(async () => {
      await firstValueFrom(
        this.admin.saveTeam(this.companyId(), {
          ...this.team(),
          id: this.team().id || crypto.randomUUID(),
        }),
      );
      this.teams.set(await firstValueFrom(this.admin.teams(this.companyId())));
      this.members.set(await firstValueFrom(this.data.members(this.challengeId())));
      this.team.set({ id: '', name: '', color: '#1e7a3c' });
      this.invalidate();
    });
  }
  addPrize() {
    this.beginPanel();
    const d = this.viewDocument();
    if (!d) return;
    this.change({
      ...d,
      prizes: [
        ...d.prizes,
        {
          publicId: crypto.randomUUID(),
          name: 'Nuevo premio',
          kind: 'position',
          rankingPosition: d.prizes.filter((p) => p.kind === 'position').length + 1,
          description: '',
          parameter: '',
          estimatedValue: null,
          pictureKey: null,
        },
      ],
    });
    this.editing.set({ kind: 'prizes', index: d.prizes.length });
  }
  editPrize(index: number, key: string, event: Event, numeric = false) {
    const d = this.viewDocument();
    if (d)
      this.change({
        ...d,
        prizes: d.prizes.map((p, i) =>
          i === index
            ? {
                ...p,
                [key]: (event.target as HTMLInputElement).type==='checkbox' ? this.checked(event) : numeric
                  ? this.value(event) === ''
                    ? null
                    : this.number(event)
                  : this.value(event),
              }
            : p,
        ),
      });
  }
  removePrize(index: number) {
    const d = this.viewDocument();
    const prize=d?.prizes[index];
    if(prize?.kind==='position'&&prize.rankingPosition!=null&&prize.rankingPosition<=3){this.feedback.set('El podio de los tres primeros puestos es obligatorio. Puedes editar sus premios.');return;}
    if (d) this.change({ ...d, prizes: d.prizes.filter((_, i) => i !== index) });
    this.editing.set(null);
  }
  setMissionKind(index: number, event: Event) {
    const value = this.value(event);
    const current = this.viewDocument()?.settings.missions[index];
    const kind = value === 'solo' ? (current?.kind === 'most' ? 'most' : 'first') : value;
    const d = this.viewDocument();
    if (d)
      this.change({
        ...d,
        settings: {
          ...d.settings,
          missions: d.settings.missions.map((m, i) =>
            i === index ? { ...m, kind: kind as Mission['kind'] } : m,
          ),
        },
      });
  }
  setStreak(key: 'length' | 'points', event: Event) {
    this.setSetting('streak', {
      length: this.viewDocument()?.settings.streak?.length ?? 3,
      points: this.viewDocument()?.settings.streak?.points ?? 0,
      [key]: this.number(event),
    });
  }
  setSimulatorExample(key:string,event:Event){this.setSetting('simulatorExample',{...this.viewDocument()?.settings.simulatorExample,[key]:this.number(event)});}
  async teamImage(event:Event){const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;await this.run(async()=>{const image=await this.images.toUploadableWebp(file);const result=await firstValueFrom(this.admin.image(this.challengeId(),image));this.team.update(t=>({...t,imageKey:result.key}));});input.value='';}
  setHidden(key: string, event: Event) {
    const hidden = this.viewDocument()?.settings.hiddenMetrics ?? [];
    this.setSetting(
      'hiddenMetrics',
      this.checked(event) ? hidden.filter((x) => x !== key) : [...new Set([...hidden, key])],
    );
  }
  setImportMode(event: Event) {
    this.mode.set(this.value(event) === 'period' ? 'period' : 'accumulated');
    this.invalidate();
  }
  invalidate() {
    this.preview.set(null);
    this.importErrors.set([]);
    this.warnings.set([]);
    if (this.uploadStep() > 2) this.uploadStep.set(2);
  }
  async chooseFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    await this.run(async () => {
      this.file.set(file);
      this.sheet.set({
        ...(await this.excel.parseMaster(file)),
        mode: this.mode(),
        allowDecreases: this.allowDecreases(),
      });
      this.invalidate();
      this.uploadStep.set(1);
      const profile = await firstValueFrom(this.admin.profile(this.companyId()));
      this.mappings.set({ ...this.publishedSettings()?.columns, ...profile.columns });
    });
  }
  mapColumn(key: string, event: Event) {
    this.mappings.update((m) => ({ ...m, [key]: this.value(event) }));
    this.invalidate();
  }
  readonly importKeys = computed(() => [
    'id_participante',
    'nombre',
    'fecha_datos',
    ...(this.publishedSettings()?.showTeams ? ['zona_equipo'] : []),
    ...(this.publishedSettings()?.metrics.map((m) => m.key) ?? []),
  ]);
  async validateUpload() {
    await this.run(async () => {
      this.importErrors.set([]);
      this.preview.set(null);
      const sheet = this.sheet();
      if (!sheet) return;
      const input = { ...sheet, mode: this.mode(), allowDecreases: this.allowDecreases() };
      try {
        const result = await firstValueFrom(
          this.data.preview(this.challengeId(), input, this.mappings()),
        );
        this.sheet.set(input);
        this.preview.set(result);
        this.warnings.set(result.warnings);
        this.uploadStep.set(2);
        if (this.saveMapping())
          await firstValueFrom(this.admin.saveProfile(this.companyId(), this.mappings()));
      } catch (e) {
        const body = (e as { error?: { errors?: string[]; warnings?: string[] } }).error;
        this.importErrors.set(body?.errors ?? [apiErrorMessage(e, 'No se pudo validar.')]);
        this.warnings.set(body?.warnings ?? []);
        this.uploadStep.set(2);
      }
    });
  }
  async publishUpload() {
    await this.run(async () => {
      const preview = this.preview(),
        sheet = this.sheet(),
        file = this.file();
      if (!preview || !sheet || !file) return;
      await firstValueFrom(
        this.data.publish(this.challengeId(), sheet, preview.previewToken, file, this.mappings()),
      );
      this.feedback.set('Actualización publicada.');
      this.file.set(null);
      this.sheet.set(null);
      this.preview.set(null);
      this.uploadStep.set(0);
      await this.refresh();
    });
  }
  async undo(id: string) {
    if (!confirm('¿Deshacer la última publicación y restaurar sus resultados anteriores?')) return;
    await this.run(async () => {
      await firstValueFrom(this.api.revertRankingPublication(this.challengeId(), id));
      await this.refresh();
      this.feedback.set('Publicación deshecha.');
    });
  }
  async download(publication: RankingPublication) {
    await this.run(async () =>
      this.downloadBlob(
        await firstValueFrom(
          this.api.publicationWorkbook(this.challengeId(), publication.publicId),
        ),
        publication.sourceName ?? 'original.xlsx',
      ),
    );
  }
  downloadBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = globalThis.document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async template() {
    await this.run(async () =>
      this.downloadBlob(
        await this.excel.masterTemplate(this.importKeys().map((k) => this.mappings()[k] || k)),
        'plantilla-maestro.xlsx',
      ),
    );
  }
  async regenerate() {
    if (
      !confirm(
        '¿Generar un código nuevo? El anterior dejará de funcionar y las sesiones de empresa se cerrarán.',
      )
    )
      return;
    await this.run(async () => {
      this.accessCode.set(
        (await firstValueFrom(this.admin.regenerate(this.companyId()))).accessCode,
      );
    });
  }
  async tv(action: 'create' | 'revoke') {
    await this.run(async () => {
      if (action === 'create') {
        const result = await firstValueFrom(this.data.createTvLink(this.challengeId()));
        this.tvLink.set(location.origin + '/tv#' + result.token);
        try{sessionStorage.setItem('ludus-tv-'+this.challengeId(),this.tvLink());}catch{}
      } else {
        await firstValueFrom(this.data.revokeTvLink(this.challengeId()));
        this.tvLink.set('');
        try{sessionStorage.removeItem('ludus-tv-'+this.challengeId());}catch{}
        this.feedback.set('Enlace TV revocado.');
      }
    });
  }
  async lifecycle() {
    await this.run(async () => {
      await this.flush();
      if (this.challenge()?.status === 'active') {
        if (!confirm('¿Cerrar el reto y finalizar sus resultados?')) return;
        await firstValueFrom(this.api.deactivate(this.challengeId()));
      } else {
        await firstValueFrom(this.api.activate(this.challengeId()));
      }
      await this.refresh();
    });
  }
  async confirmPrize(prizeId: string) {
    await this.run(async () => {
      await firstValueFrom(this.api.confirmPrize(prizeId));
      await this.refresh();
      this.feedback.set('Ganadores confirmados.');
    });
  }
  async manual(badgeId: string, code: string) {
    await this.run(async () => {
      await firstValueFrom(this.admin.award(this.challengeId(), badgeId, code));
      this.feedback.set('Concesión guardada para la próxima publicación.');
      this.invalidate();
    });
  }
  async deleteCompany() {
    if (!confirm('¿Eliminar la empresa y todos sus datos? Esta acción no se puede deshacer.'))
      return;
    await this.run(async () => {
      await firstValueFrom(this.auth.deleteCompany(this.companyId()));
      this.document.set(null);
      this.dirty.set(false);
      this.companies.set(await firstValueFrom(this.admin.companies()));
      await this.router.navigate(['/admin/empresas']);
    });
  }
  async logout() {
    await this.flush();
    await firstValueFrom(this.auth.logout());
    await this.router.navigate(['/login']);
  }
  async run(action: () => Promise<unknown>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.feedback.set('');
    try {
      await action();
    } catch (e) {
      this.error.set(
        apiErrorMessage(e, e instanceof Error ? e.message : 'No se pudo completar la operación.'),
      );
    } finally {
      this.busy.set(false);
    }
  }
}
