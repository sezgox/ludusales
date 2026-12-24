import { DatePipe, DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import {
  LucideDynamicIcon,
  LucideAward,
  LucideZap,
  LucideFlag,
  LucideFlame,
  LucideRocket,
  LucideTrendingUp,
  LucideTrophy,
  LucideCrown,
  LucideCheck,
  LucideSmile,
  LucideGem,
  LucideStar,
  LucideTarget,
  LucideShieldCheck,
  LucideUsers,
  LucideSwords,
  LucideClock,
  LucideChartNoAxesColumnIncreasing,
  LucideLockKeyhole,
  provideLucideIcons,
} from '@lucide/angular';
import type { Badge, Mission } from '../../models/challenge';
import { rarityLabels, missionLabels } from '../../models/challenge';
import { ApiUrlService } from '../../services/api-url.service';

export const gameIcons = [
  LucideAward,
  LucideZap,
  LucideFlag,
  LucideFlame,
  LucideRocket,
  LucideTrendingUp,
  LucideTrophy,
  LucideCrown,
  LucideCheck,
  LucideSmile,
  LucideGem,
  LucideStar,
  LucideTarget,
  LucideShieldCheck,
  LucideUsers,
  LucideSwords,
  LucideClock,
  LucideChartNoAxesColumnIncreasing,
  LucideLockKeyhole,
];

@Component({
  selector: 'app-badge-medal',
  imports: [NgOptimizedImage, LucideDynamicIcon],
  providers: [provideLucideIcons(...gameIcons)],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.mini]': 'mini()' },
  template: `@let b = badge();
    <span
      class="medal-wrap"
      [class]="'medal-wrap ' + b.rarity"
      [class.locked]="locked()"
      role="img"
      [attr.aria-label]="b.title + ' · ' + labels[b.rarity] + (locked() ? ' · Bloqueada' : '')"
    >
      <span class="ring">
        @if (locked()) {
          <svg lucideIcon="lock-keyhole" [size]="mini() ? 18 : 42" aria-hidden="true"></svg>
        } @else if (image(); as url) {
          <img [ngSrc]="url" width="96" height="96" alt="" />
        } @else {
          <svg [lucideIcon]="b.icon || 'award'" [size]="mini() ? 18 : 42" aria-hidden="true"></svg>
        }
      </span>
      @if (!mini()) {
        <span class="points">+{{ b.points }} <small>pts</small></span>
      }
    </span>`,
  styles: [
    `
      :host {
        display: inline-grid;
        place-items: center;
      }
      .medal-wrap {
        --rarity: #28713a;
        display: inline-grid;
        justify-items: center;
        position: relative;
        padding-bottom: 14px;
      }
      .rare {
        --rarity: #2865a2;
      }
      .epic {
        --rarity: #7740a7;
      }
      .legendary {
        --rarity: #956100;
      }
      .ring {
        display: grid;
        place-items: center;
        width: 104px;
        height: 104px;
        border: 8px solid var(--rarity);
        box-shadow:
          inset 0 0 0 3px white,
          0 3px 0 #10261a22;
        border-radius: 50%;
        background: color-mix(in srgb, var(--rarity) 13%, white);
        color: var(--rarity);
        overflow: hidden;
      }
      .ring img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .points {
        position: absolute;
        bottom: 0;
        padding: 2px 12px;
        border: 2px solid #10261a;
        border-radius: 9px;
        background: #ffc72c;
        color: #10261a;
        font:
          800 18px/1.4 Figtree,
          system-ui,
          sans-serif;
        transform: rotate(-4deg);
      }
      small {
        font-size: 11px;
      }
      .locked {
        filter: grayscale(1);
      }
      :host(.mini) .medal-wrap {
        padding: 0;
      }
      :host(.mini) .ring {
        width: 30px;
        height: 30px;
        border-width: 3px;
        box-shadow: none;
      }
    `,
  ],
})
export class BadgeMedal {
  private readonly urls = inject(ApiUrlService);
  readonly badge = input.required<Badge>();
  readonly mini = input(false);
  readonly locked = input(false);
  readonly labels = rarityLabels;
  readonly image = computed(
    () =>
      this.badge().imageUrl ||
      (this.badge().imageKey ? this.urls.endpoint('/media/' + this.badge().imageKey) : null),
  );
}

@Component({
  selector: 'app-person-avatar',
  imports: [NgOptimizedImage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span aria-hidden="true">
    @if (picture(); as url) {
      <img [ngSrc]="url" width="40" height="40" alt="" />
    } @else {
      {{ initials() }}
    }
  </span>`,
  styles: [
    `
      :host {
        display: inline-flex;
        flex: none;
        vertical-align: middle;
      }
      span {
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        border: 2px solid #10261a;
        border-radius: 50%;
        background: #e6e9da;
        color: #10261a;
        font:
          800 14px Figtree,
          system-ui,
          sans-serif;
        overflow: hidden;
      }
      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    `,
  ],
})
export class PersonAvatar {
  readonly name = input.required<string>();
  readonly picture = input<string | null | undefined>();
  readonly initials = computed(() =>
    this.name()
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0])
      .join('')
      .toLocaleUpperCase('es'),
  );
}

@Component({
  selector: 'app-mission-card',
  imports: [DatePipe, DecimalPipe, LucideDynamicIcon],
  providers: [provideLucideIcons(...gameIcons)],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@let m = mission();
    <article [class]="'mission ' + m.kind" [class.closed]="status() === 'closed'">
      <header>
        <span class="type"
          ><svg [lucideIcon]="icon()" [size]="18" aria-hidden="true"></svg
          >{{ m.kind === 'first' || m.kind === 'most' ? 'Ganador único' : labels[m.kind] }}</span
        ><strong>{{ countdown() || dateStatus() }}</strong>
      </header>
      <h3>{{ m.title }}</h3>
      <p>{{ m.description }}</p>
      <small
        >{{ m.start | date: 'd MMM' }} – {{ m.end | date: 'd MMM' }}
        @if (m.featured) {
          · <span class="featured">Inicio</span>
        }
      </small>
      <ng-content />
      <footer>
        <span>{{
          m.kind === 'first' || m.kind === 'most'
            ? 'Premio para 1'
            : m.kind === 'collective'
              ? 'Premio para todos'
              : m.kind === 'zones'
                ? 'Para cada miembro'
                : 'Para cada uno'
        }}</span
        ><strong><small>pts</small> +{{ m.reward | number: '1.0-0' }}</strong>
      </footer>
    </article>`,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
      }
      .mission {
        --type: #28713a;
        border: 2px solid #10261a;
        border-top: 8px solid var(--type);
        border-radius: 18px;
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        height: 100%;
        background: white;
        color: #10261a;
        text-align: left;
      }
      .first,
      .most {
        --type: #956100;
      }
      .collective {
        --type: #7740a7;
      }
      .zones {
        --type: #2865a2;
      }
      .closed {
        background: #f5f5ee;
        opacity: 0.8;
      }
      header {
        display: flex;
        align-items: start;
        justify-content: space-between;
        gap: 10px;
        font:
          700 12px Figtree,
          system-ui,
          sans-serif;
      }
      header strong {
        white-space: nowrap;
      }
      .type {
        display: flex;
        gap: 6px;
        align-items: center;
        color: var(--type);
        text-transform: uppercase;
        font-size: 11px;
      }
      h3 {
        margin: 0;
        font:
          800 24px/1.05 'Bricolage Grotesque',
          system-ui,
          sans-serif;
        overflow-wrap: anywhere;
      }
      p {
        margin: 0;
        font:
          400 15px/1.5 Figtree,
          system-ui,
          sans-serif;
      }
      small {
        font:
          500 12px/1.5 Figtree,
          system-ui,
          sans-serif;
        color: #4e6054;
      }
      .featured {
        border-radius: 6px;
        background: #e6e9da;
        padding: 2px 6px;
      }
      footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-top: auto;
        padding-top: 12px;
        border-top: 2px dashed #e6e9da;
        font:
          500 13px Figtree,
          system-ui,
          sans-serif;
      }
      footer strong {
        display: flex;
        align-items: center;
        gap: 6px;
        font:
          800 30px 'Bricolage Grotesque',
          system-ui,
          sans-serif;
        white-space: nowrap;
      }
      footer small {
        display: grid;
        place-items: center;
        width: 30px;
        height: 30px;
        border: 2px solid #10261a;
        border-radius: 50%;
        background: #ffc72c;
        color: #10261a;
        font-weight: 800;
      }
    `,
  ],
})
export class MissionCard {
  readonly mission = input.required<Mission>();
  readonly countdown = input('');
  readonly status = input('');
  readonly labels = missionLabels;
  readonly icon = computed(
    () =>
      ({ first: 'flag', most: 'crown', all: 'target', collective: 'users', zones: 'swords' })[
        this.mission().kind
      ],
  );
  readonly dateStatus = computed(() => {
    const today = new Date().toISOString().slice(0, 10),
      m = this.mission();
    return today < m.start ? 'Programada' : today > m.end ? 'Finalizada' : 'En curso';
  });
}

@Component({
  selector: 'app-prize-artwork',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 360 200" role="img" aria-label="Ilustración de un premio">
    <rect width="360" height="200" fill="#e6e9da" />
    <circle cx="180" cy="100" r="78" fill="#ffc72c" />
    <path d="M120 85h120v75H120z" fill="#1e7a3c" stroke="#10261a" stroke-width="4" />
    <path d="M112 70h136v28H112z" fill="#9cc659" stroke="#10261a" stroke-width="4" />
    <path d="M170 70h20v90h-20z" fill="#ffc72c" stroke="#10261a" stroke-width="4" />
    <path
      d="M180 70c-75 0-48-55-20-24l20 24c75 0 48-55 20-24z"
      fill="none"
      stroke="#10261a"
      stroke-width="5"
    />
    <path
      d="m74 52 6 13 14 2-11 10 3 14-12-7-13 7 3-14-10-10 14-2zM282 116l5 11 12 2-9 9 2 12-10-6-11 6 2-12-8-9 12-2z"
      fill="#1e7a3c"
    />
  </svg>`,
  styles: [
    `
      :host {
        display: block;
        background: #e6e9da;
        overflow: hidden;
      }
      svg {
        display: block;
        width: 100%;
        height: 100%;
        max-height: 240px;
      }
    `,
  ],
})
export class PrizeArtwork {}
