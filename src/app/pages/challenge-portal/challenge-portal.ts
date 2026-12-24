import { BadgeMedal, MissionCard, PersonAvatar, PrizeArtwork, gameIcons } from '../../components/game-visuals/game-visuals';
import { CurrencyPipe, DatePipe, DecimalPipe, DOCUMENT, NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideAward, LucideBookOpen, LucideDynamicIcon, LucideEllipsis, LucideGift, LucideHistory, LucideHouse, LucideLogOut, LucideSwords, LucideTarget, LucideTrophy, LucideUsers, provideLucideIcons } from '@lucide/angular';
import { catchError, distinctUntilChanged, firstValueFrom, map, of, startWith, switchMap, timer } from 'rxjs';
import { prizeLabels, type GamificationDetail, type Prize, type RankingEntry, type RankingHistoryPoint } from '../../models/gamification';
import { missionLabels, rarityLabels } from '../../models/challenge';
import type { Badge, BadgeRarity, Mission, MissionKind } from '../../models/challenge';
import { AuthService } from '../../services/auth.service';
import { ChallengeDataService } from '../../services/challenge-data.service';
import { GamificationApiService } from '../../services/gamification-api.service';
import { GamificationStore } from '../../services/gamification.store';

const millisecondsPerDay = 86_400_000;
const tvViews = ['Clasificación', 'Meta y equipos', 'Misiones', 'Novedades'] as const;
const navItems = [
  { path: 'inicio', title: 'Inicio', icon: 'house' },
  { path: 'ranking', title: 'Ranking', icon: 'trophy' },
  { path: 'misiones', title: 'Misiones', icon: 'target' },
  { path: 'insignias', title: 'Insignias', icon: 'award' },
  { path: 'equipos', title: 'Equipos', icon: 'users' },
  { path: 'premios', title: 'Premios', icon: 'gift' },
  { path: 'reto', title: 'Reto y reglas', icon: 'book-open' },
  { path: 'historico', title: 'Histórico', icon: 'history' },
  { path: 'mas', title: 'Más', icon: 'ellipsis' },
] as const;
const mobilePaths = new Set(['inicio', 'ranking', 'misiones', 'insignias', 'mas']);

function searchKey(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim();
}

type HistoryState = { status: 'ready'; points: RankingHistoryPoint[] } | { status: 'loading' | 'error' };

@Component({
  selector: 'app-challenge-portal',
  imports: [BadgeMedal, MissionCard, PersonAvatar, PrizeArtwork, CurrencyPipe, DatePipe, DecimalPipe, NgOptimizedImage, NgTemplateOutlet, RouterLink, LucideDynamicIcon],
  providers: [provideLucideIcons(...gameIcons, LucideAward, LucideBookOpen, LucideEllipsis, LucideGift, LucideHistory, LucideHouse, LucideLogOut, LucideSwords, LucideTarget, LucideTrophy, LucideUsers)],
  templateUrl: './challenge-portal.html',
  styleUrl: './challenge-portal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengePortal {
  private readonly auth = inject(AuthService);
  private readonly api = inject(GamificationApiService);
  private readonly data = inject(ChallengeDataService);
  private readonly store = inject(GamificationStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  private readonly queryParams = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly now = toSignal(timer(0, 60_000).pipe(map(() => new Date())), { initialValue: new Date() });

  readonly previewCompany=input<{public_id:string;name:string}|null>(null);
  readonly previewChallenge=input<GamificationDetail|null>(null);
  readonly company = computed(()=>this.previewCompany()??this.auth.company());
  readonly mobilePaths = mobilePaths;
  readonly missionLabels = missionLabels;
  readonly rarityLabels = rarityLabels;
  readonly missionKinds = ['solo','all','collective','zones'] as const;
  readonly missionFilterLabels={solo:'Ganador único',all:'Para todos',collective:'Entre todos',zones:'Por zonas'};
  readonly rarities = Object.keys(rarityLabels) as BadgeRarity[];
  get section(): typeof navItems[number]['path']|'ficha'|'tv' {
    const requested=this.previewCompany()?this.queryParams().get('view')??'inicio':this.route.snapshot.data['section'];
    return [...navItems.map(i=>i.path),'ficha','tv'].includes(requested)?requested:'inicio';
  }
  readonly gamifications = computed(() => this.previewChallenge()?[this.previewChallenge()!]:this.store.gamifications().filter(({ status }) => status !== 'draft'));
  readonly completed = computed(() => this.gamifications().filter(({ status }) => status === 'closed' || status === 'inactive'));
  readonly selectedId = computed(() => {
    if(this.previewChallenge())return this.previewChallenge()!.publicId;
    const requested = this.queryParams().get('gamification');
    const available = this.gamifications();
    if (requested && available.some((challenge) => challenge.publicId === requested)) return requested;
    return available.find((challenge) => challenge.status === 'active')?.publicId ?? null;
  });
  readonly query = computed(() => ({ gamification: this.selectedId() }));
  readonly challenge = computed(() => {
    if(this.previewChallenge())return this.previewChallenge();
    const detail = this.store.selectedGamification();
    return detail?.publicId === this.selectedId() ? detail : null;
  });
  readonly error = this.store.feedback;
  readonly scoreDigits = computed(() => '1.0-0');
  readonly loading = computed(() => {
    if(this.previewChallenge())return false;
    const company = this.company();
    return !!company && !this.error() && (!this.store.hasCompany(company.public_id) || (this.selectedId() && !this.challenge()));
  });
  readonly search = signal('');
  readonly filtersOpen=signal(false);
  readonly shareDetail=signal<{badge:Badge;entry:RankingEntry}|null>(null);
  readonly shareFeedback=signal('');
  readonly tvControls=signal(true);
  private controlsTimer: ReturnType<typeof setTimeout>|null=null;
  readonly tvViews=tvViews;
  readonly selectedZone = signal('');
  readonly rankingView = signal<'individual' | 'zones' | 'improved'>('individual');
  readonly weekly = signal(false);
  readonly missionFilter = signal<MissionKind | 'solo' | ''>('');
  readonly badgeFilter = signal<BadgeRarity | ''>('');
  readonly badgeDetail = signal<Badge | null>(null);
  readonly simulator = signal<Record<string, number>>({});
  readonly info = computed(() => this.challenge()?.challengeInfo);
  readonly pointsName = computed(()=>this.info()?.pointsName??'Ludu Points');
  readonly projection = computed(() => this.info()?.projection);
  readonly rankingMode=computed(()=>this.info()?.rankingMode??(this.info()?.showTeams?'both':'individual'));
  readonly nav = computed(() => navItems.filter(item=>(!this.info()?.enabledPages || ['inicio','ranking','equipos','reto','mas'].includes(item.path) || this.info()!.enabledPages!.includes(item.path)) && (item.path!=='equipos'||this.rankingMode()!=='individual') && (item.path!=='ranking'||this.rankingMode()!=='teams')));
  readonly primaryRankingPath=computed(()=>this.rankingMode()==='teams'?'/dashboard/equipos':'/dashboard/ranking');
  readonly openedTeam=signal<string|null>(null);
  readonly teamWeekly=signal(false);
  readonly sortedTeams=computed(()=>{const teams=[...(this.projection()?.teams??[])].sort((a,b)=>this.teamWeekly()?(b.weekAverage??0)-(a.weekAverage??0):a.position-b.position);return teams.map((t,i)=>({...t,position:this.teamWeekly()?1+teams.filter(other=>(other.weekAverage??0)>(t.weekAverage??0)).length:t.position}));});
  readonly teamDuel=computed(()=>{const [left,right]=this.sortedTeams();if(!left||!right)return null;const a=this.teamWeekly()?left.weekAverage??0:left.average,b=this.teamWeekly()?right.weekAverage??0:right.average;return{left,right,a,b,difference:a-b,share:a+b?100*a/(a+b):50};});
  readonly nextMilestone=computed(()=>this.projection()?.milestones?.find(m=>!m.achieved));
  readonly nextPrize=computed(()=>{const person=this.participant();return person?this.challenge()?.prizes.filter(p=>p.kind==='milestone'&&Number(p.parameter)>Number(person.score)).sort((a,b)=>Number(a.parameter)-Number(b.parameter))[0]:null;});
  readonly nextPrizeDistance=computed(()=>Number(this.nextPrize()?.parameter??0)-Number(this.participant()?.score??0));
  readonly missionWeeks=computed(()=>{
    const groups=new Map<string,Mission[]>();
    for(const mission of this.missions()){
      const day=new Date(mission.start+'T12:00:00');day.setDate(day.getDate()-(day.getDay()+6)%7);
      const key=day.toISOString().slice(0,10);groups.set(key,[...(groups.get(key)??[]),mission]);
    }
    const today=this.now().toISOString().slice(0,10);
    const state=(missions:Mission[])=>missions.some(m=>m.start<=today&&m.end>=today)?0:missions.some(m=>m.start>today)?1:2;
    return [...groups].sort(([a,left],[b,right])=>state(left)-state(right)||(state(left)===2?b.localeCompare(a):a.localeCompare(b))).map(([start,missions])=>({start,missions}));
  });

  readonly moreLinks = computed(() => this.nav().filter(({ path }) => !mobilePaths.has(path)));
  readonly calculatedGoal = computed(() => this.projection()?.goalTotal ?? Number(this.challenge()?.rankingTotal ?? 0));
  readonly ranking = computed(() => this.challenge()?.ranking ?? []);
  readonly zoneField = computed(() => this.challenge()?.rankingFieldHeaders?.find((field) => ['zona', 'zone'].includes(searchKey(field))));
  readonly zones = computed(() => {
    const field = this.zoneField();
    if (!field) return [];
    return Array.from(new Set(this.ranking().flatMap((entry) => entry.customFields?.[field] || []))).sort((a, b) => a.localeCompare(b, 'es'));
  });
  readonly filteredRanking = computed(() => {
    const zone = this.selectedZone();
    const field = this.zoneField();
    const rows = this.ranking().filter((entry) => !field || !zone || entry.customFields?.[field] === zone);
    if (this.rankingView() === 'improved') return rows.sort((a, b) => (b.calculation?.positionChangeFromStart??0)-(a.calculation?.positionChangeFromStart??0));
    return this.weekly() ? rows.sort((a, b) => (b.calculation?.weekPoints ?? 0) - (a.calculation?.weekPoints ?? 0)) : rows;
  });
  readonly podium = computed(() => this.ranking().slice(0, 3));
  readonly positionPrizes = computed(() => this.challenge()?.prizes.filter((prize) => (prize.kind ?? 'position') === 'position') ?? []);
  readonly extraPrizes = computed(() => this.challenge()?.prizes.filter((prize) => (prize.kind ?? 'position') !== 'position') ?? []);
  readonly eligibleCount = computed(() => this.ranking().filter(({ calculation }) => calculation?.eligible !== false).length);
  readonly highlights = computed(() => this.ranking().filter((entry) => (entry.positionChange ?? 0) > 0)
    .sort((left, right) => (right.positionChange ?? 0) - (left.positionChange ?? 0)).slice(0, 3));
  readonly missions = computed(() => (this.info()?.missions ?? []).filter(({ kind }) => !this.missionFilter() || (this.missionFilter()==='solo' ? kind==='first'||kind==='most' : kind===this.missionFilter())));
  readonly featuredMissions = computed(() => (this.info()?.missions ?? []).filter((mission) => mission.featured && this.missionResult(mission)?.status === 'active'));
  readonly badges = computed(() => (this.info()?.badges ?? []).filter((badge) => (badge.active||this.unlockedBadges().has(badge.id)) && (!this.badgeFilter() || badge.rarity === this.badgeFilter())));
  readonly unlockedBadges = computed(() => new Set(this.ranking().flatMap((entry) => entry.calculation?.badgeIds ?? [])));
  readonly ownBadges = computed(() => (this.info()?.badges ?? []).filter((badge) => this.participant()?.calculation?.badgeIds.includes(badge.id)));
  readonly ownMissions=computed(()=>(this.info()?.missions??[]).filter(m=>this.participant()?.calculation?.missionAwards?.some(a=>a.id===m.id)));
  readonly newlyUnlocked=computed(()=>{const projection=this.projection();if(!projection)return null;const ids=new Set(projection.newBadgeIds??projection.news.flatMap(item=>item.badgeId?[item.badgeId]:[]));return [...(this.info()?.badges??[])].filter(b=>ids.has(b.id)).sort((a,b)=>this.rarities.indexOf(b.rarity)-this.rarities.indexOf(a.rarity))[0]??null;});
  readonly rarityCollection=computed(()=>this.rarities.map(rarity=>({rarity,label:this.rarityLabels[rarity],total:this.info()?.badges.filter(b=>b.rarity===rarity).length??0,count:this.info()?.badges.filter(b=>b.rarity===rarity&&this.unlockedBadges().has(b.id)).length??0})));
  readonly weeklyMissionPoints=computed(()=>{const today=this.now().toISOString().slice(0,10);return(this.info()?.missions??[]).filter(m=>m.start<=today&&m.end>=today).reduce((n,m)=>n+m.reward,0);});
  readonly prizeCutCode=computed(()=>{const candidates=this.positionPrizes().flatMap(p=>this.prizeCandidates(p));return candidates.sort((a,b)=>b.position-a.position)[0]?.participantCode;});
  readonly visibleTeams=computed(()=>this.projection()?.teams.filter(t=>!this.selectedZone()||t.name===this.selectedZone())??[]);
  readonly simulatedPoints = computed(() => (this.info()?.rules ?? []).reduce((sum, rule) => sum +
    (this.simulator()[rule.metric] ?? 0) * rule.rate * (rule.multiplier === null ? 1 : rule.multiplier - 1), 0));
  readonly simulatorMetrics = computed(() => {
    const keys = new Set(this.info()?.rules.map(({ metric }) => metric));
    return this.info()?.metrics.filter(({ key }) => keys.has(key)) ?? [];
  });
  readonly participant = computed(() => this.ranking().find((entry) => entry.participantCode === (this.previewCompany()?this.queryParams().get('participant'):this.params().get('participantCode'))));
  readonly pointsToNext = computed(() => {
    const participant = this.participant();
    const ranking = this.ranking();
    if (!participant) return null;
    const target = ranking.filter((entry) => entry.position < participant.position).at(-1);
    if (!target) return null;
    const scale = 10 ** (this.challenge()?.valuePrecision ?? 0);
    const distance = Math.round(Number(target.score) * scale) - Math.round(Number(participant.score) * scale);
    return distance / scale;
  });
  readonly history = toSignal(toObservable(computed(() => {
    const company = this.company();
    const challenge = this.challenge();
    const participant = this.participant();
    return company && challenge && participant ? [company.public_id, challenge.publicId, participant.participantCode] as const : null;
  })).pipe(
    distinctUntilChanged((a, b) => a?.[0] === b?.[0] && a?.[1] === b?.[1] && a?.[2] === b?.[2]),
    switchMap((ids) => ids ? this.api.participantHistory(...ids).pipe(
      map((points): HistoryState => ({ status: 'ready', points })),
      catchError(() => of({ status: 'error' } as const)),
      startWith({ status: 'loading' } as const),
    ) : of(null)),
  ));
  readonly companyHistory = toSignal(toObservable(this.company).pipe(switchMap((company) =>
    company && this.section === 'historico' ? this.data.history(company.public_id,!!this.previewCompany()).pipe(catchError(() => of(null))) : of(null),
  )));
  readonly positionChart = computed(() => {
    const history = this.history();
    if (history?.status !== 'ready' || history.points.length < 2) return null;
    const positions = history.points.map((point) => point.position);
    const spread = Math.max(1, Math.max(...positions) - 1);
    return positions.map((position, index) => `${10 + 580 * index / (positions.length - 1)},${10 + 80 * (position - 1) / spread}`).join(' ');
  });
  readonly daysLeft = computed(() => {
    const now = this.now();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const end = Date.parse(this.challenge()?.endAt.slice(0, 10) ?? '');
    return Math.max(0, (end - today) / millisecondsPerDay);
  });
  readonly timerLabel = computed(() => {
    if (this.challenge()?.status !== 'active') return 'Reto finalizado';
    const days = this.daysLeft();
    return days > 1 ? `Quedan ${days} días` : (days === 1 ? 'Queda 1 día' : 'Termina hoy');
  });
  readonly goalPercentage = computed(() => {
    const challenge = this.challenge();
    const goal = Number(challenge?.goal);
    return goal > 0 ? Math.round(this.calculatedGoal() * 100 / goal) : 0;
  });
  readonly goalBar = computed(() => Math.min(100, this.goalPercentage()));
  readonly nextUpdate = computed(() => {
    const challenge = this.challenge();
    const days = this.info()?.updateDays ?? [];
    if (challenge?.status !== 'active' || !days.length) return null;
    const base = this.now();
    const end = new Date(challenge.endAt + 'T23:59:59');
    const publication = challenge.rankingPublishedAt ? new Date(challenge.rankingPublishedAt) : null;
    const publishedToday = publication?.toDateString() === base.toDateString();
    for (let offset = publishedToday ? 1 : 0; offset <= 7; offset += 1) {
      const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
      if (candidate <= end && days.includes(candidate.getDay() || 7)) return candidate;
    }
    return null;
  });
  readonly tvAvailable = computed(() => this.challenge()?.status === 'active' && this.challenge()?.tvEnabled === true);
  readonly tvMode = computed(() => this.section === 'tv' && this.tvAvailable());
  readonly tvSlide = signal(0);
  readonly tvPaused = signal(false);
  readonly tvTitle = computed(() => tvViews[this.tvSlide()]);
  readonly tvRanking = computed(() => this.ranking().slice(0, this.info()?.tvLimit ?? 10));
  readonly fullscreenError = signal(false);
  readonly sessionError = signal(false);

  constructor() {
    effect(()=>{const defaults=this.info()?.simulatorExample;if(defaults)untracked(()=>this.simulator.set({...defaults}));});
    effect(()=>{
      const info=this.info();if(!info)return;
      if(this.previewCompany())return;
      if(this.section==='ranking' && this.rankingMode()==='teams')void this.router.navigate(['/dashboard/equipos'],{queryParams:this.query(),replaceUrl:true});
      else if(this.section==='equipos'&&this.rankingMode()==='individual')void this.router.navigate(['/dashboard/ranking'],{queryParams:this.query(),replaceUrl:true});
      else if(info.enabledPages && !['inicio','ficha','tv','mas'].includes(this.section) && !info.enabledPages.includes(this.section))void this.router.navigate(['/dashboard/inicio'],{queryParams:this.query(),replaceUrl:true});
    });

    effect(() => {
      if(this.previewCompany())return;
      const companyId = this.company()?.public_id;
      this.store.selectCompany(companyId ?? null);
      if (companyId) untracked(() => { void this.store.ensureCompany(companyId); });
    });
    effect(() => {
      if(this.previewCompany())return;
      const companyId = this.company()?.public_id;
      const selectedId = this.selectedId();
      if (!companyId) return;
      untracked(() => {
        this.store.selectGamification(selectedId);
        if (selectedId) void this.store.ensureDetail(companyId, selectedId, true);
      });
    });
    effect((onCleanup) => {
      const enabled = this.tvMode();
      const paused = this.tvPaused();
      if (!enabled) return;
      const refresh = globalThis.setInterval(() => this.refresh(), 30_000);
      const interval = (this.info()?.tvInterval ?? 9) * 1000;
      const rotation = paused ? null : globalThis.setInterval(() => this.advanceTv(), interval);
      onCleanup(() => {
        globalThis.clearInterval(refresh);
        if (rotation !== null) globalThis.clearInterval(rotation);
      });
    });
  }

  portalPath(section:string,code?:string){return this.previewCompany()?['/admin/vista-previa']:['/dashboard',section==='persona'?'ficha':section,...(code?[code]:[])];}
  historyQuery(challenge:string, code?:string){return this.previewCompany()?{gamification:challenge,company:this.company()?.public_id,view:code?'ficha':'inicio',participant:code}:{gamification:challenge};}
  portalQuery(section:string,code?:string){return this.previewCompany()?{...this.query(),company:this.company()?.public_id,view:section,participant:code}:{...this.query()};}
  rowPosition(entry:RankingEntry):number {
    if(!this.weekly() && this.rankingView()!=='improved')return entry.position;
    const value=(e:RankingEntry)=>this.rankingView()==='improved'?(e.calculation?.positionChangeFromStart??0):(e.calculation?.weekPoints??0);
    return 1+this.ranking().filter(e=>value(e)>value(entry)).length;
  }
  rankingBadges(entry:RankingEntry){return (this.info()?.badges??[]).filter(b=>entry.calculation?.badgeIds.includes(b.id)).sort((a,b)=>(entry.calculation?.badgeAwards?.find(x=>x.id===b.id)?.date??'').localeCompare(entry.calculation?.badgeAwards?.find(x=>x.id===a.id)?.date??'')).slice(0,3);}
  matchesSearch(entry:RankingEntry){const term=searchKey(this.search());return !!term&&searchKey(entry.fullName).includes(term);}
  entryZone(entry:RankingEntry){return entry.calculation?.teamName??(this.zoneField()?entry.customFields?.[this.zoneField()!]:undefined)??'—';}
  textParts(text:string):Array<{text:string;code?:string}>{
    const parts:Array<{text:string;code?:string}>=[];let remaining=text;
    while(remaining){const match=this.ranking().map(e=>({e,index:remaining.indexOf(e.fullName)})).filter(x=>x.index>=0).sort((a,b)=>a.index-b.index||b.e.fullName.length-a.e.fullName.length)[0];if(!match){parts.push({text:remaining});break;}if(match.index)parts.push({text:remaining.slice(0,match.index)});parts.push({text:match.e.fullName,code:match.e.participantCode});remaining=remaining.slice(match.index+match.e.fullName.length);}return parts;
  }
  missionCountdown(mission:Mission){const end=Date.parse(mission.end+'T00:00:00Z'),time=Math.max(0,end-this.now().getTime());if(!time)return'Finalizada';const hours=Math.ceil(time/3_600_000);return hours>=24?`${Math.floor(hours/24)} d ${hours%24} h`:`${hours} h`;}
  badgePercentage(badge:Badge){return this.ranking().length?Math.round(this.participantsWithBadge(badge).length*100/this.ranking().length):0;}
  prizeCandidates(prize:Prize):RankingEntry[]{
    const eligible=this.ranking().filter(e=>e.calculation?.eligible!==false);
    if((prize.kind??'position')==='position')return eligible.filter(e=>e.position===prize.rankingPosition);
    if(prize.kind==='milestone')return eligible.filter(e=>+e.score>=Number(prize.parameter));
    if(prize.kind==='zone'){const zones=prize.parameter?[prize.parameter]:(this.projection()?.teams.filter(t=>t.position===1).map(t=>t.name)??[]);return eligible.filter(e=>zones.includes(this.entryZone(e)));}
    if(prize.kind==='raffle')return eligible;
    const criterion=prize.parameter,field=this.info()?.metrics.find(m=>m.key===criterion)?.label;
    const merit=(e:RankingEntry)=>criterion==='improved'?e.calculation?.positionChangeFromStart??0:criterion==='missions'?e.calculation?.missionAwards?.length??0:field?Number(e.customFields?.[field]??0):0;
    const highest=Math.max(0,...eligible.map(merit));return highest?eligible.filter(e=>merit(e)===highest):[];
  }
  initials(entry: RankingEntry): string {
    return entry.fullName.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase('es');
  }

  refresh(): void {
    const companyId = this.company()?.public_id;
    const selectedId = this.selectedId();
    if (companyId) void this.store.ensureCompany(companyId, true);
    if (companyId && selectedId) void this.store.ensureDetail(companyId, selectedId, true);
  }

  advanceTv(): void {
    this.tvSlide.update((slide) => (slide + 1) % tvViews.length);
  }

  previousTv(): void { this.tvSlide.update((slide) => (slide + tvViews.length - 1) % tvViews.length); }

  missionResult(mission: Mission) { const result=this.projection()?.missions.find(({id})=>id===mission.id);if(!result)return undefined;const today=this.now().toISOString().slice(0,10);return{...result,status:today<mission.start?'upcoming':today>mission.end?'closed':result.status}; }
  missionKindLabel(mission: Mission): string { return missionLabels[mission.kind]; }
  metricLabel(key: string): string { return this.info()?.metrics.find(metric => metric.key === key)?.label ?? key; }

  prizeLabel(prize: Prize): string {
    if (prize.rankingPosition) return `${prize.rankingPosition}.º puesto`;
    return prizeLabels[prize.kind ?? 'position'];
  }

  prizeCandidate(prize: Prize): RankingEntry | undefined {
    return prize.rankingPosition === null ? undefined : this.ranking().find(({ position, calculation }) =>
      position === prize.rankingPosition && calculation?.eligible !== false);
  }

  teamMvp(code: string): RankingEntry | undefined {
    return this.ranking().find(({ participantCode }) => participantCode === code);
  }

  participantsWithBadge(badge: Badge) { return this.ranking().filter((entry) => entry.calculation?.badgeIds.includes(badge.id)); }

  showBadge(badge: Badge, dialog: HTMLDialogElement): void {
    this.badgeDetail.set(badge);
    dialog.showModal();
  }

  setRankingView(value: string): void {
    if (value === 'individual' || value === 'zones' || value === 'improved') this.rankingView.set(value);
  }

  setSimulator(metric: string, input: HTMLInputElement): void {
    this.simulator.update((values) => ({ ...values, [metric]: Number.isFinite(input.valueAsNumber) ? Math.max(0, input.valueAsNumber) : 0 }));
  }

  shareBadge(badge: Badge, entry: RankingEntry): void {
    this.shareDetail.set({badge,entry}); this.shareFeedback.set('');
  }
  async copyAchievement(): Promise<void> {
    const detail=this.shareDetail();if(!detail)return;
    try { await navigator.clipboard.writeText(`${detail.entry.fullName} consiguió «${detail.badge.title}» en ${this.challenge()?.title}. +${detail.badge.points} puntos.`);this.shareFeedback.set('Logro copiado. Ya puedes compartirlo.'); }
    catch { this.shareFeedback.set('No se pudo copiar. Selecciona el texto de la tarjeta para compartirlo.'); }
  }
  revealTvControls():void {
    this.tvControls.set(true);if(this.controlsTimer)clearTimeout(this.controlsTimer);
    this.controlsTimer=setTimeout(()=>this.tvControls.set(false),4000);
  }
  formatField(field:string,value:string):string {
    const key=searchKey(field),raw=value.trim();if(!/^-?\d+([.,]\d+)?$/.test(raw))return value;
    const number=Number(raw.replace(',','.'));const money=/importe|euros|facturaci|amount/.test(key);
    return new Intl.NumberFormat('de-DE',money?{style:'currency',currency:'EUR'}:{maximumFractionDigits:/puntos|points/.test(key)?0:2}).format(number);
  }
  newsPerson(code?:string):RankingEntry|undefined{return this.ranking().find(p=>p.participantCode===code);}

  async toggleFullscreen(target: HTMLElement): Promise<void> {
    this.fullscreenError.set(false);
    try {
      if (this.document.fullscreenElement) await this.document.exitFullscreen();
      else await target.requestFullscreen();
    } catch {
      this.fullscreenError.set(true);
    }
  }

  async logout(): Promise<void> {
    this.sessionError.set(false);
    try {
      await firstValueFrom(this.auth.logout());
      await this.router.navigateByUrl('/login');
    } catch {
      this.sessionError.set(true);
    }
  }
}
