export type TierGroup = 
  | 'low_tier'      // Iron ~ Platinum
  | 'emerald_plus'  // Emerald+
  | 'diamond_plus'  // Diamond+
  | 'master_plus'   // Master+
  | 'grandmaster_plus'; // Grandmaster+

export interface ChampionStats {
  championId: number;
  tierGroup: TierGroup;
  patchVersion: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  pickRate: number;
  banRate: number;
  winRate: number;
  lane?: string;
  updatedAt: Date;
}

export interface CounterMatchup {
  championId: number;
  opponentId: number;
  tierGroup: TierGroup;
  gamesPlayed: number;
  wins: number;
  winRate: number;
}

export interface DuoSynergy {
  champion1Id: number;
  champion2Id: number;
  tierGroup: TierGroup;
  gamesPlayed: number;
  wins: number;
  winRate: number;
  synergyScore: number;
}

export interface RecommendationResult {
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

export interface RecommendationReason {
  type: 'win_rate' | 'counter' | 'synergy' | 'role_balance' | 'ban_protection' | 'archetype_fit' | 'archetype_combo';
  description: string;
  value: number;
  weight: number;
}

export interface TeamComposition {
  hasTank: boolean;
  hasEngage: boolean;
  hasPeel: boolean;
  hasDamage: boolean;
  hasCC: boolean;
  missingRoles: string[];
}
