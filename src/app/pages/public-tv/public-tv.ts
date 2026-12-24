import { MissionCard, PersonAvatar } from '../../components/game-visuals/game-visuals';
import { DatePipe, DecimalPipe, DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { catchError, of, startWith, switchMap, timer } from 'rxjs';
import { ChallengeDataService } from '../../services/challenge-data.service';

const titles = ['Clasificación', 'Meta y equipos', 'Misiones', 'Novedades'] as const;

@Component({
  selector: 'app-public-tv',
  imports: [MissionCard, PersonAvatar, DatePipe, DecimalPipe],
  template: `
    <main #screen (pointermove)="revealControls()" (keydown)="revealControls()">
      @if (data(); as view) {
        <header>
          <h1>{{ view.title }}</h1>
          <div class="actions" [class.hidden-controls]="!controls()">
            <a href="/login">Salir</a>
            <button type="button" (click)="move(-1)" aria-label="Vista anterior" title="Vista anterior">←</button>
            <button type="button" [attr.aria-pressed]="paused()" (click)="paused.set(!paused())" [attr.aria-label]="paused()?'Reanudar':'Pausar'" title="Pausar o reanudar">{{ paused()?'▶':'Ⅱ' }}</button>
            <button type="button" (click)="move(1)" aria-label="Siguiente vista" title="Siguiente vista">→</button>
            <button type="button" (click)="fullscreen(screen)" aria-label="Pantalla completa" title="Pantalla completa">⛶</button>
          </div>
        </header>
        <p>Actualizado el {{ view.updatedAt | date:'d MMM yyyy, HH:mm' }} · {{ daysLeft() }} días restantes</p>
        @if (fullscreenError()) {<p role="alert">El navegador no permitió cambiar a pantalla completa.</p>}
        <section aria-labelledby="tv-title">
          <h2 id="tv-title">{{ title() }}</h2><div class="dots" aria-label="Vistas de la rotación">@for(label of titles;track label;let i=$index){<button [attr.aria-label]="label" [attr.aria-pressed]="slide()===i" (click)="slide.set(i)"></button>}</div>
          @switch (slide()) {
            @case (0) {
              @if(view.rankingMode==='teams'){<ul>@for(team of view.teams;track team.name){<li><strong>{{ team.name }}</strong><span>{{ team.average | number:'1.0-0' }} pts de media</span></li>}</ul>}
              @if(view.rankingMode!=='teams'){<div class="podium">@for(entry of view.ranking.slice(0,3);track $index){<article [class]="'place place-'+entry.position"><app-person-avatar [name]="entry.name"/><strong>{{ entry.name }}</strong><span>{{ entry.score|number:'1.0-0' }} pts</span><b>{{ entry.position }}</b></article>}</div><ol>@for (entry of view.ranking; track $index) {
                <li><span>{{ entry.position }}.º</span><app-person-avatar [name]="entry.name"/><strong>{{ entry.name }}</strong><span>{{ entry.score | number:digits() }} {{ view.rankingUnit }}</span></li>
              } @empty {<li>Aún no hay puntuaciones publicadas.</li>}</ol>}
            }
            @case (1) {
              @if (view.goal) {
                <p class="total">{{ view.goalTotal | number:digits() }} de {{ view.goal | number:digits() }} {{ view.goalUnit }}</p>
                <progress [value]="view.goalTotal" [max]="view.goal" aria-label="Meta colectiva"></progress>
              }
              <ul>@for (team of view.teams; track team.name) {<li><strong>{{ team.name }}</strong><span>{{ team.average | number:'1.0-0' }} {{ view.rankingUnit }} por persona</span></li>}</ul>
              @if (!view.goal && !view.teams.length) {<p>Aún no hay resultados para esta vista.</p>}
            }
            @case (2) {<div class="missions">@for(mission of view.missions;track mission.id){<app-mission-card [mission]="mission"><p>{{ mission.progress|number:'1.0-2' }} / {{ mission.threshold|number:'1.0-2' }}</p></app-mission-card>}@empty{<p>No hay misiones publicadas.</p>}</div>}
            @case (3) { <ul>@for (item of view.news; track $index) {<li>{{ item }}</li>} @empty {<li>Aún no hay novedades publicadas.</li>}</ul> }
          }
        </section>
        @if(view.activeMission){<footer>Misión activa · {{ view.activeMission }}</footer>}
      } @else if (data() === null) {<h1>Pantalla no disponible</h1><p>Solicita un enlace activo al equipo de Ludus Sales.</p>}
      @else {<p role="status">Cargando pantalla…</p>}
    </main>
  `,
  styles: [`
    :host { display: block; background: #10261a; color: #fff; font: 600 18px/1.4 Figtree, system-ui, sans-serif; }
    main { box-sizing: border-box; overflow: auto; background: #10261a; min-height: 100dvh; padding: clamp(16px, 4vw, 60px); width: 100%; max-width: 1300px; margin: auto; }
    main:fullscreen { max-width: none; }
    header, .actions { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
    h1, h2 { font-family: 'Bricolage Grotesque',system-ui,sans-serif; line-height: 1.1; margin: 0; }
    h1 { font-size: clamp(28px, 4vw, 58px); }
    h2 { font-size: clamp(26px, 3vw, 42px); color: #ffc72c; }
    button, a { display:inline-flex; align-items:center; min-height: 44px; box-sizing:border-box; padding: 6px 18px; border: 2px solid #b9cbbb; border-radius: 12px; background: #10261a; color: #fff; font: inherit; cursor: pointer; text-decoration:none; }
    footer {margin-top:24px;padding:20px;border-radius:18px;background:#ffc72c;color:#10261a;}
    button[aria-pressed=true] { background: #ffc72c; color: #10261a; }
    button:focus-visible { outline: 3px solid #ffc72c; outline-offset: 3px; }
    section { border: 2px solid #778f7b; border-radius: 16px; padding: clamp(14px, 3vw, 32px); margin-top: 24px; }
    ul, ol { list-style: none; padding: 0; margin-bottom: 0; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; justify-content: space-between; padding-block: 10px; border-bottom: 1px solid #778f7b; font-size: clamp(17px, 2.1vw, 28px); }
    .actions{transition:opacity .2s}.actions.hidden-controls{opacity:0}.actions:hover,.actions:focus-within{opacity:1}.actions button{padding-inline:12px}.dots{display:flex;gap:8px;margin:18px 0}.dots button{width:24px;min-height:12px;padding:0;border-radius:20px}.missions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:20px;margin-top:24px;color:#10261a}.podium{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:12px;max-width:900px;margin:32px auto}.place{display:grid;justify-items:center;text-align:center;gap:10px;font-size:clamp(14px,2vw,24px)}.place b{display:grid;place-items:center;background:#d9ded2;color:#10261a;width:100%;height:100px;border-radius:14px 14px 0 0;font-size:42px}.place-1{grid-area:1/2}.place-1 b{height:150px;background:#ffc72c}.place-2{grid-area:1/1}.place-3{grid-area:1/3}.place-3 b{height:75px;background:#d9a77f}@media(prefers-reduced-motion:reduce){.actions{transition:none}}
    .total { font-size: clamp(24px, 4vw, 50px); }
    progress { accent-color: #ffc72c; width: 100%; height: 20px; }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PublicTv {
  private readonly api = inject(ChallengeDataService);
  private readonly document = inject(DOCUMENT);
  readonly slide = signal(0);
  readonly titles=titles;
  readonly controls=signal(true);
  private controlsTimer:ReturnType<typeof setTimeout>|null=null;
  revealControls():void {this.controls.set(true);if(this.controlsTimer)clearTimeout(this.controlsTimer);this.controlsTimer=setTimeout(()=>this.controls.set(false),4000);}
  readonly paused = signal(false);
  readonly fullscreenError = signal(false);
  readonly title = computed(() => titles[this.slide()]);
  readonly data = toSignal(inject(ActivatedRoute).fragment.pipe(switchMap((token) => token ? timer(0, 15_000).pipe(
    switchMap(() => this.api.readTv(token).pipe(catchError(() => of(null)))), startWith(undefined),
  ) : of(null))));
  readonly digits = computed(() => '1.0-0');
  readonly daysLeft = computed(() => Math.max(0, Math.ceil((Date.parse(this.data()?.endAt ?? '') - Date.now()) / 86_400_000)) || 0);
  private readonly seconds = computed(() => this.data()?.seconds);

  constructor() {
    effect((cleanup) => {
      const seconds = this.seconds();
      if (!seconds || this.paused()) return;
      const id = globalThis.setInterval(() => this.move(1), seconds * 1000);
      cleanup(() => globalThis.clearInterval(id));
    });
  }

  move(step: number): void { this.slide.update((slide) => (slide + titles.length + step) % titles.length); }

  async fullscreen(screen: HTMLElement): Promise<void> {
    this.fullscreenError.set(false);
    try {
      if (this.document.fullscreenElement) await this.document.exitFullscreen();
      else await screen.requestFullscreen();
    } catch {
      this.fullscreenError.set(true);
    }
  }
}
