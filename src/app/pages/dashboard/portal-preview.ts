import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { AdminDocument } from '../../models/admin';
import type { Badge, Mission } from '../../models/challenge';
import { rarityLabels, missionLabels } from '../../models/challenge';
import type { Prize } from '../../models/gamification';
import { ApiUrlService } from '../../services/api-url.service';
import { LucideDynamicIcon, LucideZap, LucideFlag, LucideFlame, LucideRocket, LucideTrendingUp, LucideTrophy, LucideCrown, LucideCheck, LucideSmile, LucideGem, LucideStar, LucideTarget, LucideShieldCheck, LucideUsers, LucideSwords, LucideClock, LucideAward, provideLucideIcons } from '@lucide/angular';
@Component({
  selector: 'app-portal-preview',
  imports: [DecimalPipe, NgOptimizedImage, LucideDynamicIcon],
  providers: [provideLucideIcons(LucideZap, LucideFlag, LucideFlame, LucideRocket, LucideTrendingUp, LucideTrophy, LucideCrown, LucideCheck, LucideSmile, LucideGem, LucideStar, LucideTarget, LucideShieldCheck, LucideUsers, LucideSwords, LucideClock, LucideAward)],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (shownBadge(); as b) {
      <article class="preview-card badge">
        <span [class]="'medal ' + b.rarity">
          @if (image(b.imageKey, b.imageUrl); as url) {
            <img [ngSrc]="url" width="80" height="80" alt="" />
          } @else {
            <svg [lucideIcon]="b.icon || 'award'" [size]="38" aria-hidden="true"></svg>
          }</span
        ><strong>{{ b.title }}</strong
        ><span>{{ rarityLabels[b.rarity] }} · +{{ b.points }} pts</span>
        <p>{{ b.description }}</p>
      </article>
    } @else if (shownMission(); as m) {
      <article class="preview-card mission">
        <span class="kicker">{{ missionLabels[m.kind] }}</span
        ><strong>{{ m.title }}</strong>
        <p>{{ m.description }}</p>
        <small>{{ m.start }} – {{ m.end }}</small
        ><b class="reward">+{{ m.reward }} pts</b>
      </article>
    } @else if (shownPrize(); as p) {
      <article class="preview-card prize">
        @if (image(p.pictureKey, p.pictureUrl); as url) {
          <img [ngSrc]="url" width="320" height="180" alt="" />
        }
        <span class="kicker">{{
          p.kind === 'position'
            ? 'Puesto ' + p.rankingPosition
            : p.kind === 'raffle'
              ? 'Sorteo'
              : p.kind === 'zone'
                ? 'Por zona'
                : p.kind === 'milestone'
                  ? 'Por hito'
                  : 'Especial'
        }}</span
        ><strong>{{ p.name }}</strong>
        <p>{{ p.description }}</p>
        @if (p.estimatedValue != null) {
          <span>{{ p.estimatedValue | number: '1.0-2' }} €</span>
        }
      </article>
    } @else if (document(); as doc) {
      <article class="preview-card hero">
        @if (doc.coverKey) {
          <img [ngSrc]="image(doc.coverKey)!" width="640" height="200" alt="Portada del reto" />
        }
        <span class="kicker">{{ doc.general.startAt }} – {{ doc.general.endAt }}</span
        ><strong>{{ doc.general.title }}</strong>
        <div [innerHTML]="doc.general.description"></div>
        @if (doc.general.goal) {
          <p>Meta colectiva · {{ doc.general.goal }} {{ doc.general.goalUnit }}</p>
        }
        <span class="chip">{{
          doc.settings.rankingMode === 'teams'
            ? 'Ranking por equipos'
            : doc.settings.rankingMode === 'both'
              ? 'Individual y equipos'
              : 'Ranking individual'
        }}</span>
      </article>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        color: #10261a;
        font:
          16px/1.5 Figtree,
          system-ui,
          sans-serif;
      }
      .preview-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 24px;
        border: 2px solid #10261a;
        border-radius: 18px;
        background: white;
        overflow: hidden;
      }
      .preview-card > strong {
        font:
          800 24px/1.15 'Bricolage Grotesque',
          system-ui,
          sans-serif;
      }
      .badge {
        text-align: center;
        align-items: center;
      }
      .medal {
        display: grid;
        place-items: center;
        width: 80px;
        height: 80px;
        border: 3px solid #10261a;
        border-radius: 50%;
        font-size: 38px;
        overflow: hidden;
        background: #dff0e3;
      }
      .rare {
        background: #dce8f5;
      }
      .epic {
        background: #eee2fa;
      }
      .legendary {
        background: #ffc72c;
      }
      .medal img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .kicker {
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        font-weight: 800;
      }
      .preview-card p {
        margin: 0;
      }
      .reward {
        align-self: flex-end;
        background: #ffc72c;
        border: 2px solid #10261a;
        border-radius: 12px;
        padding: 8px 14px;
      }
      .prize img,
      .hero img {
        width: calc(100% + 48px);
        height: auto;
        max-height: 220px;
        object-fit: cover;
        margin: -24px -24px 4px;
      }
      .chip {
        padding: 8px;
        background: #ffc72c;
        border-radius: 12px;
        font-weight: 700;
      }
    `,
  ],
})
export class PortalPreview {
  private readonly urls = inject(ApiUrlService);
  readonly document = input<AdminDocument | null>(null);
  readonly kind = input('');
  readonly index = input(0);
  readonly badge = input<Badge | null>(null);
  readonly mission = input<Mission | null>(null);
  readonly prize = input<Prize | null>(null);
  readonly rarityLabels = rarityLabels;
  readonly missionLabels = missionLabels;
  readonly shownBadge = computed(
    () =>
      this.badge() ??
      (this.kind() === 'badges' ? this.document()?.settings.badges[this.index()] : null),
  );
  readonly shownMission = computed(
    () =>
      this.mission() ??
      (this.kind() === 'missions' ? this.document()?.settings.missions[this.index()] : null),
  );
  readonly shownPrize = computed(() => {
    const p = this.prize();
    return p
      ? { ...p, pictureKey: null }
      : this.kind() === 'prizes'
        ? { ...this.document()?.prizes[this.index()], pictureUrl: null }
        : null;
  });
  image(key?: string | null, url?: string | null) {
    return url ?? (key ? this.urls.endpoint('/media/' + key) : null);
  }
  symbol(icon?: string) {
    return (
      (
        {
          zap: 'ϟ',
          flag: '⚑',
          flame: '♨',
          rocket: '↗',
          'trending-up': '↗',
          trophy: '♜',
          crown: '♛',
          check: '✓',
          smile: '☺',
          gem: '◇',
          star: '★',
          target: '◎',
          'shield-check': '⬡',
          users: '♧',
          swords: '⚔',
          clock: '◷',
        } as Record<string, string>
      )[icon ?? ''] ?? '✦'
    );
  }
}
