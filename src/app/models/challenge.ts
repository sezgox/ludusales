export type Metric = { key: string; label: string; kind: 'sum' | 'latest' | 'max'; integer: boolean };
export type PointRule = { metric: string; label: string; rate: number; multiplier: number | null };
export type Minimum = { metric: string; operator: '>=' | '<='; value: number; label: string };
export type ImportMode = 'accumulated' | 'period';
export type MissionKind = 'first' | 'most' | 'all' | 'collective' | 'zones';
export type Mission = { id: string; title: string; description: string; kind: MissionKind; metric: string; threshold: number; start: string; end: string; reward: number; featured: boolean };
export type BadgeRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type BadgeRule = 'metric' | 'points' | 'streak' | 'position' | 'climb' | 'minimums' | 'missions' | 'hold' | 'first1' | 'weekly' | 'leader' | 'record' | 'zone' | 'duel' | 'played' | 'won' | 'manual';
export type Badge = { id: string; title: string; description: string; rarity: BadgeRarity; points: number; rule: BadgeRule; metric: string; threshold: number; active: boolean; icon?: string; imageKey?: string; imageUrl?: string; scope?: 'update' | 'challenge'; consecutive?: number };
export type Duel = { id: string; title: string; round: string; format: 'solo' | 'pairs'; left: string[]; right: string[]; leftFrom: string; rightFrom: string;
  metric: string; start: string; end: string; stake: string; useZone: boolean };
export type DuelResult = Pick<Duel, 'id' | 'title' | 'round' | 'start' | 'end' | 'stake' | 'format' | 'left' | 'right'> & {
  leftScore: number; rightScore: number; winner: 'left' | 'right' | null; status: 'upcoming' | 'active' | 'closed';
};
export type ChallengeMember = { id: number; code: string; fullName: string; zone: string; active: boolean; teamId?: string|null; teamColor?: string; role?: string };
export type TeamResult = { name: string; total: number; average: number; position: number; change: number | null; mvpCode: string; count: number; id?: string|null; color?: string; imageUrl?:string; weekAverage?: number; streak?:number; members?:Array<{code:string;name:string;score:number}> };
export type MissionResult = { id: string; status: 'upcoming' | 'active' | 'closed'; progress: number; leaders: Array<{ key: string; code?:string; value: number }>; winnerCount: number; winners?:Array<{code:string;name:string}> };
export type NewsItem = { text: string; priority: number; change?:number; code?: string; relatedCode?:string; metric?:string; badgeId?: string; missionId?: string };
export type GoalMilestone = {id:string;percentage:number;points:number;reward:string};
export type ChallengeSettings = {
  pointsName?:string; simulatorExample?:Record<string,number>; dataIssueInstructions?:string;
  rankingMode?: 'individual'|'teams'|'both'; enabledPages?:string[]; milestones?:GoalMilestone[];
  metrics: Metric[]; rules: PointRule[]; minimums: Minimum[]; tieBreakers: string[];
  streak: { length: number; points: number } | null;
  goalMetric: string | null; missions: Mission[]; badges: Badge[]; duels: Duel[]; mode: ImportMode;
  columns: Record<string, string>; showTeams: boolean; showDuels: boolean; showPhotos: boolean;
  anonymousFrom: number | null; hiddenMetrics: string[]; tvInterval: number; tvLimit: number; updateDays: number[];
};
export type ChallengeInfo = Pick<ChallengeSettings, 'pointsName' | 'simulatorExample' | 'dataIssueInstructions' | 'streak' | 'rules' | 'minimums' | 'tieBreakers' | 'missions' | 'badges' | 'showTeams' | 'showDuels' | 'tvInterval' | 'tvLimit' | 'updateDays' | 'rankingMode' | 'enabledPages' | 'milestones'> & {
  metrics: Array<Pick<Metric, 'key' | 'label'>>;
  projection: { dataDate: string; goalTotal: number; teams: TeamResult[]; missions: MissionResult[]; duels: DuelResult[]; news: NewsItem[];newBadgeIds?:string[]; milestones?:Array<GoalMilestone & {achieved:boolean}> } | null;
};
export type Calculation = { positionChangeFromStart?:number; teamId?:string|null; teamName?:string; teamColor?:string; weekPoints: number; distance: number | null; streak: number; eligible: boolean; minimumsMissing: string[]; breakdown: Array<{ label: string; points: number }>; badgeIds: string[]; badgeAwards?:Array<{id:string;date:string;points:number}>;missionAwards?:Array<{id:string;date:string;points:number}> };
export type MasterSheet = { sourceName: string; sourceHash: string; headers: string[]; rows: Array<Record<string, string | number>> };
export type MasterInput = MasterSheet & { mode: ImportMode; allowDecreases: boolean };
export type MasterPreview = { previewToken: string; entries: Array<{ code: string; fullName: string; score: number; position: number; eligible: boolean; minimumsMissing: string[] }>; projection: { news: NewsItem[] }; warnings: string[] };
export type TvDisplay = { missions?:Array<Mission & {progress:number}>; rankingMode?:'individual'|'teams'|'both'; title: string;endAt?:string;activeMission?:string|null; rankingUnit: string; valuePrecision: number; updatedAt: string | null; seconds: number;
  ranking: Array<{ position: number; score: number; name: string }>; goal: number | null; goalUnit: string | null; goalTotal: number;
  teams: Array<{ name: string; average: number }>; news: string[] };
export type ChallengeHistory = { podiums: Record<string, Array<{ name: string; code?:string; position: number; score: number }>>;
  specialPrizes?:Record<string,Array<{id:string;title:string;kind:string;winners:Array<{name:string;code:string}>}>>;
  records: Array<{ title: string; name: string; code?:string; challenge: string; value: number; unit: string }> };

export const missionLabels: Record<MissionKind, string> = {
  first: 'El primero en llegar', most: 'Quien más consiga', all: 'Para todos los que lo logren', collective: 'Entre todos', zones: 'Por zonas',
};
export const rarityLabels: Record<BadgeRarity, string> = { common: 'Común', rare: 'Rara', epic: 'Épica', legendary: 'Legendaria' };
