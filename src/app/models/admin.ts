import type { ChallengeSettings, Badge, BadgeRule, Mission } from './challenge';
import type { GamificationPayload, PrizePayload } from './gamification';
export type AdminPrize = PrizePayload & { publicId: string; pictureKey: string | null; active?: boolean };
export type AdminDocument = {
  general: GamificationPayload;
  settings: ChallengeSettings;
  coverKey: string | null;
  prizes: AdminPrize[];
};
export type DraftResponse = {
  document: AdminDocument;
  revision: string;
  publishedRevision: string | null;
};
export type CompanySummary = {
  public_id: string;
  name: string;
  email: string | null;
  people: number;
  challengeId: string | null;
  lastUpload: string | null;
  challengeTitle?: string;
  challengeStatus?: string;
  nextUpload?: string | null;
};
export type Team = { id: string; name: string; color: string; imageKey?:string|null };
export const badgeConditions: Array<{ key: BadgeRule; label: string }> = [
  { key: 'metric', label: 'Primera vez que una métrica supera un valor' },
  { key: 'points', label: 'Umbral de puntos' },
  { key: 'streak', label: 'Racha de actualizaciones' },
  { key: 'position', label: 'Alcanzar una posición' },
  { key: 'hold', label: 'Mantener una posición' },
  { key: 'first1', label: 'Primero tras la primera actualización' },
  { key: 'climb', label: 'Subir puestos' },
  { key: 'weekly', label: 'Mejorar todas las semanas' },
  { key: 'leader', label: 'Líder en una métrica' },
  { key: 'record', label: 'Récord del reto' },
  { key: 'minimums', label: 'Cumplir los mínimos' },
  { key: 'missions', label: 'Misiones completadas (0 = todas)' },
  { key: 'zone', label: 'Zona ganadora al cierre' },
  { key: 'duel', label: 'Adelantar al de arriba por poco' },
  { key: 'played', label: 'Retos jugados' },
  { key: 'won', label: 'Retos ganados' },
  { key: 'manual', label: 'Concesión manual' },
];
export const rarityPoints = { common: 5, rare: 10, epic: 25, legendary: 50 } as const;
export function standardBadges(): Badge[] {
  const rows: Array<[string, string, string, Badge['rarity'], BadgeRule, string, number, number?]> =
    [
      [
        'Primera venta',
        'Primera venta registrada del reto.',
        'zap',
        'common',
        'metric',
        'ventas_cerradas',
        1,
      ],
      ['Pistoletazo', 'Ir primero tras la primera actualización.', 'flag', 'epic', 'first1', '', 1],
      ['En racha', 'Sumar en tres actualizaciones seguidas.', 'flame', 'rare', 'streak', '', 3],
      [
        'Imparable',
        'Sumar en seis actualizaciones seguidas.',
        'flame',
        'legendary',
        'streak',
        '',
        6,
      ],
      ['Cohete', 'Subir dos puestos en una actualización.', 'rocket', 'epic', 'climb', '', 2],
      ['Remontada', 'Subir cinco puestos desde el inicio.', 'trending-up', 'epic', 'climb', '', 5],
      [
        'Escalador',
        'Mejorar la posición todas las semanas.',
        'chart-no-axes-column-increasing',
        'legendary',
        'weekly',
        '',
        0,
      ],
      ['Podio', 'Entrar en el top tres.', 'trophy', 'rare', 'position', '', 3],
      [
        'Rey de la colina',
        'Mantener el primer puesto tres actualizaciones.',
        'crown',
        'legendary',
        'hold',
        '',
        1,
        3,
      ],
      ['Elegible', 'Cumplir todos los mínimos.', 'check', 'common', 'minimums', '', 0],
      ['Centurión', 'Alcanzar cien puntos.', 'award', 'common', 'points', '', 100],
      [
        'Cliente feliz',
        'Satisfacción media de 4,8 o más.',
        'smile',
        'rare',
        'metric',
        'satisfaccion_media',
        4.8,
      ],
      [
        'Estratega',
        'Liderar el producto estratégico.',
        'gem',
        'epic',
        'leader',
        'ventas_estrategicas',
        0,
      ],
      [
        'Cazador de récords',
        'Batir el récord de venta del reto.',
        'star',
        'epic',
        'record',
        'venta_maxima',
        0,
      ],
      ['Misión cumplida', 'Completar una misión.', 'target', 'common', 'missions', '', 1],
      [
        'Rey de las misiones',
        'Completar todas las misiones.',
        'shield-check',
        'legendary',
        'missions',
        '',
        0,
      ],
      ['Jugador de equipo', 'Estar en la zona ganadora al cerrar.', 'users', 'rare', 'zone', '', 0],
      [
        'Duelista',
        'Adelantar al de arriba estando a menos de diez puntos.',
        'swords',
        'epic',
        'duel',
        '',
        10,
      ],
      ['Veterano', 'Participar en tres retos.', 'clock', 'common', 'played', '', 3],
      ['Campeón', 'Ganar un reto.', 'trophy', 'legendary', 'won', '', 1],
    ];
  return rows.map(
    ([title, description, icon, rarity, rule, metric, threshold, consecutive], i) => ({
      id: 'standard-' + i,
      title,
      description,
      icon,
      rarity,
      rule,
      metric,
      threshold,
      consecutive: consecutive ?? 3,
      points: rarityPoints[rarity],
      active: true,
      scope: i === 5 ? 'challenge' : 'update',
    }),
  );
}
export function missionTemplates(start: string, end: string): Mission[] {
  const rows: Array<[string, string, Mission['kind'], string, number, number]> = [
    [
      'El más rápido',
      'Cierra tres ventas estratégicas antes que nadie.',
      'first',
      'ventas_estrategicas',
      3,
      50,
    ],
    [
      'Rey de la semana',
      'Cierra más ventas que nadie esta semana.',
      'most',
      'ventas_cerradas',
      0,
      40,
    ],
    [
      'Cinco estrellas',
      'Consigue tres encuestas de cinco estrellas.',
      'all',
      'encuestas_5_estrellas',
      3,
      20,
    ],
    ['Triple racha', 'Suma en tres actualizaciones seguidas.', 'all', 'racha', 3, 15],
    [
      'Meta del 75 %',
      'Alcanzad juntos el objetivo colectivo.',
      'collective',
      'importe_vendido',
      22500,
      100,
    ],
    ['Duelo de zonas', 'La zona con mejor media de puntos gana.', 'zones', 'puntos', 0, 30],
  ];
  return rows.map(([title, description, kind, metric, threshold, reward]) => ({
    id: crypto.randomUUID(),
    title,
    description,
    kind,
    metric,
    threshold,
    reward,
    start,
    end,
    featured: true,
  }));
}
