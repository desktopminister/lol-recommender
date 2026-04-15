import { EventEmitter } from 'events';
import fs from 'fs';
import path from 'path';

type TierGroup =
  | 'low_tier'
  | 'emerald_plus'
  | 'diamond_plus'
  | 'master_plus'
  | 'grandmaster_plus';

type Position = 'top' | 'jungle' | 'mid' | 'adc' | 'support';
type Archetype = 'tank' | 'fighter' | 'assassin' | 'marksman' | 'mage' | 'support';

interface DraftMember {
  cellId: number;
  championId: number;
  assignedPosition: string;
}

interface DraftState {
  isActive: boolean;
  localPlayerCellId: number;
  myTeam: DraftMember[];
  theirTeam: DraftMember[];
  bans: { myTeamBans: number[]; theirTeamBans: number[] };
}

interface RecommendationReason {
  type: 'win_rate' | 'counter' | 'synergy' | 'role_balance' | 'ban_protection' | 'archetype_fit' | 'archetype_combo';
  description: string;
  value: number;
  weight: number;
}

interface RecommendationResult {
  championId: number;
  championName: string;
  score: number;
  winRate: number;
  pickRate: number;
  archetypes?: string[];
  targetPosition?: string;
  reasons: RecommendationReason[];
  confidence: 'high' | 'medium' | 'low';
  gamesSampled: number;
}

interface ChampionStatRecord {
  championId: number;
  games: number;
  wins: number;
  losses: number;
  winRate: string;
}

interface MatchupRecord {
  winRate: string;
  games: number;
}

interface ArchetypeStatRecord {
  games: number;
  wins: number;
}

interface ArchetypeStats {
  pairs: Map<string, ArchetypeStatRecord>;
}

const POSITION_ALIASES: Record<string, Position> = {
  TOP: 'top',
  top: 'top',
  JUNGLE: 'jungle',
  jungle: 'jungle',
  MIDDLE: 'mid',
  middle: 'mid',
  mid: 'mid',
  BOTTOM: 'adc',
  bottom: 'adc',
  adc: 'adc',
  UTILITY: 'support',
  utility: 'support',
  support: 'support'
};

const POSITION_LABELS: Record<Position, string> = {
  top: 'TOP',
  jungle: 'JUNGLE',
  mid: 'MID',
  adc: 'ADC',
  support: 'SUPPORT'
};

const ARCHETYPE_LABELS: Record<Archetype, string> = {
  tank: 'Tank',
  fighter: 'Fighter',
  assassin: 'Assassin',
  marksman: 'AD Ranged',
  mage: 'Mage',
  support: 'Support'
};

const CHAMPION_POSITIONS: Record<number, Position[]> = {
  1: ['mid', 'top'],
  2: ['top', 'jungle'],
  3: ['mid', 'top', 'support'],
  5: ['top', 'jungle', 'mid'],
  7: ['mid'],
  8: ['mid', 'top'],
  9: ['mid'],
  10: ['top', 'mid', 'support'],
  11: ['jungle', 'mid'],
  13: ['mid', 'top', 'support'],
  15: ['adc', 'mid'],
  16: ['support'],
  18: ['adc'],
  19: ['top', 'jungle'],
  20: ['support'],
  21: ['adc'],
  22: ['adc', 'mid'],
  23: ['top'],
  24: ['top', 'jungle'],
  25: ['mid', 'support'],
  27: ['top', 'support'],
  28: ['jungle', 'mid'],
  29: ['adc'],
  30: ['mid'],
  32: ['jungle'],
  33: ['jungle', 'top'],
  35: ['jungle', 'mid'],
  36: ['top'],
  37: ['support'],
  38: ['mid'],
  39: ['top', 'mid'],
  40: ['support'],
  41: ['mid', 'top'],
  43: ['support', 'mid'],
  44: ['jungle', 'support'],
  45: ['mid', 'jungle', 'support'],
  48: ['top', 'jungle'],
  50: ['mid', 'support'],
  51: ['adc'],
  53: ['support'],
  54: ['top'],
  55: ['mid'],
  57: ['top', 'jungle'],
  58: ['top', 'jungle'],
  59: ['top', 'jungle'],
  60: ['jungle', 'mid'],
  61: ['mid'],
  62: ['top', 'jungle'],
  63: ['mid', 'jungle'],
  64: ['top', 'jungle'],
  67: ['adc', 'top'],
  68: ['top'],
  69: ['mid', 'adc', 'top'],
  72: ['jungle'],
  74: ['mid', 'top', 'support'],
  75: ['top', 'jungle'],
  76: ['jungle'],
  77: ['jungle'],
  78: ['top', 'support'],
  79: ['mid', 'jungle', 'support'],
  80: ['jungle', 'mid'],
  81: ['adc'],
  82: ['mid', 'top'],
  83: ['top'],
  84: ['mid'],
  85: ['top', 'mid', 'adc'],
  86: ['top'],
  89: ['support'],
  90: ['mid'],
  91: ['mid', 'jungle'],
  92: ['top', 'mid'],
  96: ['adc'],
  98: ['top', 'support'],
  99: ['mid', 'support'],
  101: ['mid'],
  102: ['jungle', 'mid'],
  103: ['mid'],
  104: ['jungle'],
  105: ['mid'],
  106: ['top', 'jungle'],
  107: ['jungle', 'top'],
  110: ['adc'],
  111: ['top', 'support'],
  112: ['mid'],
  114: ['top'],
  115: ['jungle'],
  117: ['support'],
  119: ['adc'],
  120: ['top', 'jungle'],
  121: ['mid', 'jungle'],
  122: ['top'],
  126: ['top', 'mid'],
  131: ['mid', 'jungle'],
  134: ['mid'],
  141: ['top', 'jungle'],
  142: ['mid'],
  143: ['support', 'mid', 'top'],
  145: ['mid', 'adc'],
  150: ['mid'],
  154: ['jungle', 'top'],
  157: ['top', 'mid'],
  161: ['mid', 'support'],
  163: ['jungle', 'mid'],
  202: ['adc'],
  203: ['jungle', 'adc'],
  222: ['adc'],
  223: ['support'],
  235: ['adc', 'support'],
  236: ['adc'],
  238: ['mid', 'jungle'],
  240: ['top'],
  254: ['jungle', 'top'],
  266: ['top'],
  267: ['mid', 'support'],
  350: ['support'],
  360: ['adc'],
  412: ['support'],
  420: ['mid', 'top'],
  421: ['jungle'],
  427: ['jungle', 'support'],
  429: ['adc'],
  432: ['support'],
  497: ['support'],
  498: ['adc'],
  517: ['top', 'mid', 'support'],
  518: ['mid', 'jungle'],
  526: ['adc'],
  555: ['adc'],
  777: ['top', 'mid']
};

const TANK_SET = new Set<number>([14, 31, 32, 36, 54, 57, 79, 89, 98, 111, 154, 201, 223]);
const ASSASSIN_SET = new Set<number>([7, 28, 38, 55, 84, 91, 105, 107, 121, 141, 238, 254, 517]);
const MAGE_SET = new Set<number>([1, 8, 9, 13, 25, 30, 34, 43, 45, 50, 55, 61, 63, 69, 74, 90, 99, 101, 103, 112, 131, 134, 136, 142, 161, 163, 268, 518]);
const MARKSMAN_SET = new Set<number>([15, 18, 21, 22, 29, 51, 67, 81, 96, 110, 119, 145, 202, 222, 235, 236, 360, 429, 498, 526, 555]);
const SUPPORT_SET = new Set<number>([16, 20, 37, 40, 43, 53, 89, 117, 223, 267, 350, 412, 432, 497]);
const FIGHTER_SET = new Set<number>([2, 5, 19, 23, 24, 39, 41, 48, 58, 59, 62, 64, 75, 77, 78, 80, 82, 86, 92, 102, 104, 106, 107, 114, 120, 122, 126, 150, 157, 203, 240, 266, 420, 777]);

const TIER_DIRECTORY_GROUPS: Record<TierGroup, string[]> = {
  low_tier: ['IRON_I', 'IRON_II', 'IRON_III', 'IRON_IV', 'BRONZE_I', 'BRONZE_II', 'BRONZE_III', 'BRONZE_IV', 'SILVER_I', 'SILVER_II', 'SILVER_III', 'SILVER_IV', 'GOLD_I', 'GOLD_II', 'GOLD_III', 'GOLD_IV', 'PLATINUM_I', 'PLATINUM_II', 'PLATINUM_III', 'PLATINUM_IV'],
  emerald_plus: ['EMERALD_I', 'EMERALD_II', 'EMERALD_III', 'EMERALD_IV'],
  diamond_plus: ['DIAMOND_I', 'DIAMOND_II', 'DIAMOND_III', 'DIAMOND_IV'],
  master_plus: ['MASTER', 'GRANDMASTER', 'CHALLENGER'],
  grandmaster_plus: ['GRANDMASTER', 'CHALLENGER']
};

class SimpleDatabase {
  private championStatsById = new Map<number, ChampionStatRecord>();
  private counterPicks: Record<string, Record<string, MatchupRecord>> = {};
  private synergies: Record<string, Record<string, MatchupRecord>> = {};
  private totalMatches = 0;
  private patchDirectory = '';

  private getDatabaseRoot(): string {
    const possiblePaths = [
      path.join(process.resourcesPath, 'database'),
      path.join(process.cwd(), 'database'),
      path.join(process.cwd(), '..', 'database'),
      path.join(__dirname, '..', '..', '..', 'database'),
      path.resolve('database')
    ];

    for (const candidate of possiblePaths) {
      try {
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      } catch {
        continue;
      }
    }

    return possiblePaths[0];
  }

  async initialize(patchVersion: string): Promise<void> {
    this.patchDirectory = path.join(this.getDatabaseRoot(), patchVersion);

    const statsPath = path.join(this.patchDirectory, 'champion_stats.json');
    const advancedPath = path.join(this.patchDirectory, 'advanced_stats.json');

    this.championStatsById.clear();
    this.counterPicks = {};
    this.synergies = {};
    this.totalMatches = 0;

    if (fs.existsSync(statsPath)) {
      const rawStats = JSON.parse(fs.readFileSync(statsPath, 'utf-8'));
      this.totalMatches = rawStats.totalMatches || 0;
      for (const championStat of rawStats.championStats || []) {
        this.championStatsById.set(championStat.championId, championStat);
      }
    }

    if (fs.existsSync(advancedPath)) {
      const advancedStats = JSON.parse(fs.readFileSync(advancedPath, 'utf-8'));
      this.counterPicks = advancedStats.counterPicks || {};
      this.synergies = advancedStats.synergies || {};
    }
  }

  async getChampionStat(championId: number): Promise<{ winRate: number; gamesPlayed: number; pickRate: number }> {
    const stats = this.championStatsById.get(championId);
    if (!stats) {
      return { winRate: 0.5, gamesPlayed: 0, pickRate: 0 };
    }

    return {
      winRate: Number.parseFloat(stats.winRate) / 100,
      gamesPlayed: stats.games,
      pickRate: this.totalMatches > 0 ? (stats.games / this.totalMatches) * 100 : 0
    };
  }

  async getCounterMatchups(championId: number): Promise<Array<{ opponentId: number; winRate: number; gamesPlayed: number }>> {
    const counters = this.counterPicks[String(championId)];
    if (!counters) {
      return [];
    }

    return Object.entries(counters).map(([opponentId, data]) => ({
      opponentId: Number(opponentId),
      winRate: Number.parseFloat(data.winRate) / 100,
      gamesPlayed: data.games
    }));
  }

  async getDuoSynergies(championId: number): Promise<Array<{ partnerId: number; winRate: number; gamesPlayed: number }>> {
    const synergies = this.synergies[String(championId)];
    if (!synergies) {
      return [];
    }

    return Object.entries(synergies).map(([partnerId, data]) => ({
      partnerId: Number(partnerId),
      winRate: Number.parseFloat(data.winRate) / 100,
      gamesPlayed: data.games
    }));
  }

  getMatchFiles(tierGroup: TierGroup): string[] {
    const matchesRoot = path.join(this.patchDirectory, 'matches');
    const files: string[] = [];

    for (const directoryName of TIER_DIRECTORY_GROUPS[tierGroup]) {
      const directoryPath = path.join(matchesRoot, directoryName);
      if (!fs.existsSync(directoryPath)) {
        continue;
      }

      for (const entry of fs.readdirSync(directoryPath, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.json')) {
          files.push(path.join(directoryPath, entry.name));
        }
      }
    }

    return files;
  }
}

export class Recommender extends EventEmitter {
  private db = new SimpleDatabase();
  private currentPatch: string | null = null;
  private archetypeStatsCache = new Map<TierGroup, ArchetypeStats>();

  async initialize(patchVersion: string): Promise<void> {
    this.currentPatch = patchVersion;
    await this.db.initialize(patchVersion);
    this.archetypeStatsCache.clear();
  }

  async generateRecommendations(draftState: DraftState, selectedTier: TierGroup): Promise<RecommendationResult[]> {
    if (!this.currentPatch) {
      throw new Error('Recommender not initialized');
    }

    const localPlayer = draftState.myTeam.find((member) => member.cellId === draftState.localPlayerCellId) || null;
    const targetPosition = this.normalizePosition(localPlayer?.assignedPosition || '');

    const allyPicks = draftState.myTeam.filter((member) => member.championId !== 0).map((member) => member.championId);
    const enemyPicks = draftState.theirTeam.filter((member) => member.championId !== 0).map((member) => member.championId);
    const bannedChampions = [
      ...draftState.bans.myTeamBans,
      ...draftState.bans.theirTeamBans
    ];
    const unavailableChampions = new Set([...allyPicks, ...enemyPicks, ...bannedChampions]);

    const candidates = Object.keys(CHAMPION_POSITIONS)
      .map(Number)
      .filter((championId) => !unavailableChampions.has(championId))
      .filter((championId) => !targetPosition || CHAMPION_POSITIONS[championId]?.includes(targetPosition));

    const teamArchetypes = this.collectTeamArchetypes(allyPicks);
    const archetypeStats = this.getOrBuildArchetypeStats(selectedTier);

    const recommendations = await Promise.all(
      candidates.map((championId) =>
        this.calculateScore(championId, selectedTier, targetPosition, teamArchetypes, allyPicks, enemyPicks, draftState, archetypeStats)
      )
    );

    return recommendations.sort((left, right) => right.score - left.score).slice(0, 10);
  }

  private async calculateScore(
    championId: number,
    selectedTier: TierGroup,
    targetPosition: Position | null,
    teamArchetypes: Set<Archetype>,
    allyPicks: number[],
    enemyPicks: number[],
    draftState: DraftState,
    archetypeStats: ArchetypeStats
  ): Promise<RecommendationResult> {
    const reasons: RecommendationReason[] = [];
    let totalScore = 0;

    const candidateArchetypes = this.getChampionArchetypes(championId);
    const stats = await this.db.getChampionStat(championId);
    const counterMatchups = await this.db.getCounterMatchups(championId);
    const synergies = await this.db.getDuoSynergies(championId);

    const baseWinRateScore = this.clamp((stats.winRate - 0.5) * 180, -8, 18);
    totalScore += baseWinRateScore;
    reasons.push({
      type: 'win_rate',
      description: `Base solo queue win rate ${this.toPercent(stats.winRate)}`,
      value: baseWinRateScore,
      weight: 0.28
    });

    totalScore += this.clamp(stats.pickRate * 0.1, 0, 7);

    const counterScore = this.calculateCounterScore(counterMatchups, enemyPicks, selectedTier);
    totalScore += counterScore.score;
    if (counterScore.reason) {
      reasons.push(counterScore.reason);
    }

    const synergyScore = this.calculateSynergyScore(synergies, allyPicks);
    totalScore += synergyScore.score;
    if (synergyScore.reason) {
      reasons.push(synergyScore.reason);
    }

    const archetypeFitScore = this.calculateArchetypeFitScore(candidateArchetypes, teamArchetypes, targetPosition);
    totalScore += archetypeFitScore.score;
    if (archetypeFitScore.reason) {
      reasons.push(archetypeFitScore.reason);
    }

    const archetypeComboScore = this.calculateArchetypeComboScore(candidateArchetypes, teamArchetypes, archetypeStats);
    totalScore += archetypeComboScore.score;
    if (archetypeComboScore.reason) {
      reasons.push(archetypeComboScore.reason);
    }

    const banProtectionScore = this.calculateBanProtectionScore(counterMatchups, draftState);
    totalScore += banProtectionScore.score;
    if (banProtectionScore.reason) {
      reasons.push(banProtectionScore.reason);
    }

    return {
      championId,
      championName: `Champion ${championId}`,
      score: this.clamp(50 + totalScore, 1, 99.9),
      winRate: stats.winRate * 100,
      pickRate: stats.pickRate,
      archetypes: candidateArchetypes.map((archetype) => ARCHETYPE_LABELS[archetype]),
      targetPosition: targetPosition ? POSITION_LABELS[targetPosition] : undefined,
      reasons: reasons.sort((left, right) => right.value - left.value).slice(0, 4),
      confidence: this.resolveConfidence(stats.gamesPlayed),
      gamesSampled: stats.gamesPlayed
    };
  }

  private calculateCounterScore(
    counterMatchups: Array<{ opponentId: number; winRate: number; gamesPlayed: number }>,
    enemyPicks: number[],
    selectedTier: TierGroup
  ): { score: number; reason?: RecommendationReason } {
    if (enemyPicks.length === 0) {
      return { score: 0 };
    }

    const minimumSample = selectedTier === 'grandmaster_plus' || selectedTier === 'master_plus' ? 8 : 5;
    const relevantMatchups = counterMatchups.filter(
      (matchup) => enemyPicks.includes(matchup.opponentId) && matchup.gamesPlayed >= minimumSample
    );

    if (relevantMatchups.length === 0) {
      return { score: 0 };
    }

    const averageEdge =
      relevantMatchups.reduce((sum, matchup) => sum + (matchup.winRate - 0.5), 0) / relevantMatchups.length;
    const score = this.clamp(averageEdge * 140, -12, 16);

    return {
      score,
      reason: {
        type: 'counter',
        description: `${relevantMatchups.length} favorable matchup(s) into current enemy picks`,
        value: score,
        weight: 0.22
      }
    };
  }

  private calculateSynergyScore(
    synergies: Array<{ partnerId: number; winRate: number; gamesPlayed: number }>,
    allyPicks: number[]
  ): { score: number; reason?: RecommendationReason } {
    if (allyPicks.length === 0) {
      return { score: 0 };
    }

    const relevantSynergies = synergies.filter(
      (synergy) => allyPicks.includes(synergy.partnerId) && synergy.gamesPlayed >= 5
    );

    if (relevantSynergies.length === 0) {
      return { score: 0 };
    }

    const averageBoost =
      relevantSynergies.reduce((sum, synergy) => sum + (synergy.winRate - 0.5), 0) / relevantSynergies.length;
    const score = this.clamp(averageBoost * 100, -6, 10);

    return {
      score,
      reason: {
        type: 'synergy',
        description: `${relevantSynergies.length} direct duo synergy signal(s) from match history`,
        value: score,
        weight: 0.16
      }
    };
  }

  private calculateArchetypeFitScore(
    candidateArchetypes: Archetype[],
    teamArchetypes: Set<Archetype>,
    targetPosition: Position | null
  ): { score: number; reason?: RecommendationReason } {
    const missingArchetypes: Archetype[] = [];

    if (!teamArchetypes.has('tank')) {
      missingArchetypes.push('tank');
    }
    if (!teamArchetypes.has('mage')) {
      missingArchetypes.push('mage');
    }
    if (!teamArchetypes.has('marksman')) {
      missingArchetypes.push('marksman');
    }
    if (!teamArchetypes.has('assassin') && !teamArchetypes.has('fighter')) {
      missingArchetypes.push('fighter');
    }

    const coveredArchetypes = [...new Set(candidateArchetypes.filter((archetype) => missingArchetypes.includes(archetype)))];
    let score = coveredArchetypes.length * 6;

    if (targetPosition && score > 0) {
      score += 3;
    }

    score = this.clamp(score, 0, 18);
    if (score === 0) {
      return { score: 0 };
    }

    return {
      score,
      reason: {
        type: 'archetype_fit',
        description: `Adds missing team profile: ${coveredArchetypes.map((archetype) => ARCHETYPE_LABELS[archetype]).join(', ')}`,
        value: score,
        weight: 0.18
      }
    };
  }

  private calculateArchetypeComboScore(
    candidateArchetypes: Archetype[],
    teamArchetypes: Set<Archetype>,
    archetypeStats: ArchetypeStats
  ): { score: number; reason?: RecommendationReason } {
    const existingArchetypes = [...teamArchetypes];
    let bestDescription = '';
    let bestScore = 0;

    for (const candidateArchetype of candidateArchetypes) {
      for (const teamArchetype of existingArchetypes) {
        const pairStats = archetypeStats.pairs.get(this.getPairKey(candidateArchetype, teamArchetype));
        if (!pairStats || pairStats.games < 20) {
          continue;
        }

        const winRate = pairStats.wins / pairStats.games;
        const score = this.clamp((winRate - 0.5) * 160, -6, 14);

        if (score > bestScore) {
          bestScore = score;
          bestDescription = `${ARCHETYPE_LABELS[candidateArchetype]} + ${ARCHETYPE_LABELS[teamArchetype]} teams win ${this.toPercent(winRate)} (${pairStats.games} games)`;
        }
      }
    }

    if (!bestDescription) {
      return { score: 0 };
    }

    return {
      score: bestScore,
      reason: {
        type: 'archetype_combo',
        description: bestDescription,
        value: bestScore,
        weight: 0.18
      }
    };
  }

  private calculateBanProtectionScore(
    counterMatchups: Array<{ opponentId: number; winRate: number; gamesPlayed: number }>,
    draftState: DraftState
  ): { score: number; reason?: RecommendationReason } {
    const bannedChampions = new Set([
      ...draftState.bans.myTeamBans,
      ...draftState.bans.theirTeamBans
    ]);

    const removedBadMatchups = counterMatchups.filter(
      (matchup) => bannedChampions.has(matchup.opponentId) && matchup.winRate < 0.47 && matchup.gamesPlayed >= 5
    );

    if (removedBadMatchups.length === 0) {
      return { score: 0 };
    }

    const score = this.clamp(removedBadMatchups.length * 2.5, 0, 8);
    return {
      score,
      reason: {
        type: 'ban_protection',
        description: `${removedBadMatchups.length} difficult matchup(s) already removed by bans`,
        value: score,
        weight: 0.08
      }
    };
  }

  private collectTeamArchetypes(championIds: number[]): Set<Archetype> {
    const teamArchetypes = new Set<Archetype>();
    for (const championId of championIds) {
      for (const archetype of this.getChampionArchetypes(championId)) {
        teamArchetypes.add(archetype);
      }
    }
    return teamArchetypes;
  }

  private getChampionArchetypes(championId: number): Archetype[] {
    const positions = CHAMPION_POSITIONS[championId] || [];
    const archetypes = new Set<Archetype>();

    if (TANK_SET.has(championId)) {
      archetypes.add('tank');
    }
    if (ASSASSIN_SET.has(championId)) {
      archetypes.add('assassin');
    }
    if (MAGE_SET.has(championId)) {
      archetypes.add('mage');
    }
    if (MARKSMAN_SET.has(championId) || positions.includes('adc')) {
      archetypes.add('marksman');
    }
    if (SUPPORT_SET.has(championId) || positions.includes('support')) {
      archetypes.add('support');
    }
    if (FIGHTER_SET.has(championId) || positions.includes('top') || positions.includes('jungle')) {
      archetypes.add('fighter');
    }

    if (archetypes.size === 0) {
      if (positions.includes('mid')) {
        archetypes.add('mage');
      } else if (positions.includes('adc')) {
        archetypes.add('marksman');
      } else if (positions.includes('support')) {
        archetypes.add('support');
      } else {
        archetypes.add('fighter');
      }
    }

    return [...archetypes];
  }

  private normalizePosition(position: string): Position | null {
    return POSITION_ALIASES[position] || null;
  }

  private getOrBuildArchetypeStats(tierGroup: TierGroup): ArchetypeStats {
    const cached = this.archetypeStatsCache.get(tierGroup);
    if (cached) {
      return cached;
    }

    const stats: ArchetypeStats = {
      pairs: new Map<string, ArchetypeStatRecord>()
    };

    for (const matchFile of this.db.getMatchFiles(tierGroup)) {
      try {
        const match = JSON.parse(fs.readFileSync(matchFile, 'utf-8'));
        const participants = Array.isArray(match.participants) ? match.participants : [];
        this.recordTeamArchetypes(stats, participants.filter((participant: any) => participant.win === true), true);
        this.recordTeamArchetypes(stats, participants.filter((participant: any) => participant.win === false), false);
      } catch {
        continue;
      }
    }

    this.archetypeStatsCache.set(tierGroup, stats);
    return stats;
  }

  private recordTeamArchetypes(stats: ArchetypeStats, teamParticipants: Array<{ championId: number }>, won: boolean): void {
    if (!teamParticipants.length) {
      return;
    }

    const teamArchetypes = [...this.collectTeamArchetypes(teamParticipants.map((participant) => participant.championId))];
    for (let index = 0; index < teamArchetypes.length; index += 1) {
      for (let pairIndex = index + 1; pairIndex < teamArchetypes.length; pairIndex += 1) {
        const key = this.getPairKey(teamArchetypes[index], teamArchetypes[pairIndex]);
        const current = stats.pairs.get(key) || { games: 0, wins: 0 };
        current.games += 1;
        if (won) {
          current.wins += 1;
        }
        stats.pairs.set(key, current);
      }
    }
  }

  private getPairKey(left: Archetype, right: Archetype): string {
    return [left, right].sort().join('|');
  }

  private resolveConfidence(gamesPlayed: number): 'high' | 'medium' | 'low' {
    if (gamesPlayed >= 80) {
      return 'high';
    }
    if (gamesPlayed >= 25) {
      return 'medium';
    }
    return 'low';
  }

  private toPercent(value: number): string {
    return `${(value * 100).toFixed(1)}%`;
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }
}
