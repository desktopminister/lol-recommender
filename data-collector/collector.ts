import { RiotAPIClient } from './services/riot-api/client';
import { PatchDetector } from './services/patch-detector';
import { Database } from '../database/database';
import { config, validateConfig } from './config/env';

interface CollectionStats {
  totalMatches: number;
  newMatches: number;
  errors: number;
  startTime: Date;
}

interface TierConfig {
  name: string;
  tier: string;
  division?: string;
  queue: string;
  maxMatches: number;
}

const TIER_CONFIGS: TierConfig[] = [
  { name: 'low_tier', tier: 'PLATINUM', division: 'I', queue: 'RANKED_SOLO_5x5', maxMatches: 400 },
  { name: 'low_tier', tier: 'GOLD', division: 'I', queue: 'RANKED_SOLO_5x5', maxMatches: 400 },
  { name: 'low_tier', tier: 'SILVER', division: 'I', queue: 'RANKED_SOLO_5x5', maxMatches: 400 },
  { name: 'low_tier', tier: 'BRONZE', division: 'I', queue: 'RANKED_SOLO_5x5', maxMatches: 400 },
  { name: 'low_tier', tier: 'IRON', division: 'I', queue: 'RANKED_SOLO_5x5', maxMatches: 400 },
  { name: 'emerald_plus', tier: 'EMERALD', division: 'I', queue: 'RANKED_SOLO_5x5', maxMatches: 400 },
  { name: 'diamond_plus', tier: 'DIAMOND', division: 'I', queue: 'RANKED_SOLO_5x5', maxMatches: 500 },
  { name: 'master_plus', tier: 'MASTER', queue: 'RANKED_SOLO_5x5', maxMatches: 500 },
  { name: 'grandmaster_plus', tier: 'GRANDMASTER', queue: 'RANKED_SOLO_5x5', maxMatches: 300 },
  { name: 'grandmaster_plus', tier: 'CHALLENGER', queue: 'RANKED_SOLO_5x5', maxMatches: 300 },
];

export class DataCollector {
  private api: RiotAPIClient;
  private patchDetector: PatchDetector;
  private db: Database;
  private currentPatch: string | null = null;
  private isRunning: boolean = false;
  private stats: CollectionStats = {
    totalMatches: 0,
    newMatches: 0,
    errors: 0,
    startTime: new Date()
  };

  constructor() {
    this.api = new RiotAPIClient();
    this.patchDetector = new PatchDetector();
    this.db = new Database();

    // 패치 변경 감지
    this.patchDetector.on('patch-changed', async ({ oldVersion, newVersion }) => {
      console.log(`[Collector] Patch changed from ${oldVersion} to ${newVersion}`);
      await this.handlePatchChange(newVersion);
    });
  }

  /**
   * 초기화
   */
  async initialize(): Promise<void> {
    // 설정 검증
    const errors = validateConfig();
    if (errors.length > 0) {
      throw new Error(`Configuration errors:\n${errors.join('\n')}`);
    }

    // 데이터베이스 연결
    await this.db.connect();

    // 현재 패치 확인
    this.currentPatch = await this.patchDetector.getCurrentPatch();
    console.log('[Collector] Current patch:', this.currentPatch);

    // 데이터베이스 초기화
    await this.db.initialize(this.currentPatch!);

    // 패치 모니터링 시작
    await this.patchDetector.startMonitoring(config.patch.checkIntervalHours);

    console.log('[Collector] Initialized successfully');
  }

  /**
   * 패치 변경 처리
   */
  private async handlePatchChange(newPatch: string): Promise<void> {
    console.log(`[Collector] Initializing database for new patch: ${newPatch}`);
    this.currentPatch = newPatch;
    await this.db.initialize(newPatch);
    
    // 통계 초기화
    this.resetStats();
    
    // 즉시 새 패치 데이터 수집 시작
    await this.collectAllTiers();
  }

  /**
   * 모든 티어 데이터 수집
   */
  async collectAllTiers(): Promise<void> {
    if (this.isRunning) {
      console.log('[Collector] Already running, skipping...');
      return;
    }

    this.isRunning = true;
    this.resetStats();
    this.stats.startTime = new Date();

    console.log('[Collector] Starting data collection for all tiers...');

    try {
      for (const tierConfig of TIER_CONFIGS) {
        await this.collectTier(tierConfig);
      }

      this.printStats();
    } catch (error) {
      console.error('[Collector] Collection error:', error);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * 특정 티어 데이터 수집
   */
  private async collectTier(tierConfig: TierConfig): Promise<void> {
    console.log(`[Collector] Collecting ${tierConfig.name} (${tierConfig.tier})...`);

    try {
      // 해당 티어의 소환사 목록 가져오기
      const summoners = await this.api.getLeagueEntries(
        tierConfig.queue,
        tierConfig.tier,
        tierConfig.division
      );

      if (!summoners || summoners.length === 0) {
        console.log(`[Collector] No summoners found for ${tierConfig.tier}`);
        return;
      }

    console.log(`[Collector] Found ${summoners.length} summoners in ${tierConfig.tier}`);

    // 각 소환사의 최근 매치 수집
    let matchesCollected = 0;
    const processedMatchIds = new Set<string>();

    for (const summoner of summoners.slice(0, 50)) { // 상위 50명만
      if (matchesCollected >= tierConfig.maxMatches) break;

      try {
        // League entries에서 바로 puuid 사용 (새로운 API)
        const puuid = summoner.puuid;
        if (!puuid) {
          console.log(`[Collector] No PUUID in league entry`);
          continue;
        }

        console.log(`[Collector] Processing summoner (PUUID: ${puuid.substring(0, 15)}...)`);

        // 최근 매치 목록
        const matchIds = await this.api.getMatchList(puuid, 0, 20);

        for (const matchId of matchIds) {
          if (processedMatchIds.has(matchId)) continue;
          if (matchesCollected >= tierConfig.maxMatches) break;

          try {
            // 이미 수집된 매치인지 확인
            const isCollected = await this.db.isMatchCollected(this.currentPatch!, matchId);
            if (isCollected) continue;

            // 매치 상세 정보
            const match = await this.api.getMatch(matchId);
            if (!match) continue;

            // 매치 정보 저장
            await this.processMatch(match, tierConfig.name);

            processedMatchIds.add(matchId);
            matchesCollected++;
            this.stats.totalMatches++;
            this.stats.newMatches++;

            // 진행 상황 로깅
            if (this.stats.newMatches % 100 === 0) {
              console.log(`[Collector] Progress: ${this.stats.newMatches} matches collected`);
            }
          } catch (error) {
            console.error(`[Collector] Error processing match ${matchId}:`, error);
            this.stats.errors++;
          }
        }
      } catch (error) {
        console.error(`[Collector] Error processing summoner ${summoner.summonerName}:`, error);
        this.stats.errors++;
      }
    }

      console.log(`[Collector] Collected ${matchesCollected} matches for ${tierConfig.name}`);

    } catch (error) {
      console.error(`[Collector] Error collecting ${tierConfig.tier}:`, error);
      this.stats.errors++;
    }
  }

  /**
   * 매치 정보 처리 및 저장
   */
  private async processMatch(match: any, tierGroup: string): Promise<void> {
    if (!match.info) return;

    const { gameCreation, participants } = match.info;

    // 팀별로 분리
    const teams: { [key: number]: any[] } = { 100: [], 200: [] };
    participants.forEach((p: any) => {
      teams[p.teamId].push(p);
    });

    // 각 참가자별 통계 업데이트
    for (const participant of participants) {
      const championId = participant.championId;
      const lane = this.mapLane(participant.lane, participant.teamPosition);
      const won = participant.win;

      // 챔피언 기본 통계
      await this.db.updateChampionStats(
        this.currentPatch!,
        championId,
        tierGroup,
        lane,
        won
      );

      // 카운터 매치업 (같은 라인 상대)
      const opponentTeamId = participant.teamId === 100 ? 200 : 100;
      const opponent = teams[opponentTeamId].find((p: any) => 
        this.mapLane(p.lane, p.teamPosition) === lane
      );

      if (opponent) {
        await this.db.updateCounterMatchup(
          this.currentPatch!,
          championId,
          opponent.championId,
          tierGroup,
          won
        );
      }

      // 듀오 시너지 (같은 팀)
      const teammates = teams[participant.teamId].filter((p: any) => p.participantId !== participant.participantId);
      for (const teammate of teammates.slice(0, 2)) { // 최대 2명과의 시너지만 계산
        await this.db.updateDuoSynergy(
          this.currentPatch!,
          championId,
          teammate.championId,
          tierGroup,
          won
        );
      }
    }

    // 매치 기록
    await this.db.recordMatch(this.currentPatch!, match.metadata.matchId, tierGroup, gameCreation);
  }

  /**
   * 라인 매핑
   */
  private mapLane(lane: string, position: string): string {
    // teamPosition 우선
    const positionMap: { [key: string]: string } = {
      'TOP': 'top',
      'JUNGLE': 'jungle',
      'MIDDLE': 'mid',
      'BOTTOM': 'adc',
      'UTILITY': 'support'
    };

    if (position && positionMap[position]) {
      return positionMap[position];
    }

    // lane으로 판단
    const laneMap: { [key: string]: string } = {
      'TOP': 'top',
      'JUNGLE': 'jungle',
      'MIDDLE': 'mid',
      'BOTTOM': 'adc',
      'SUPPORT': 'support'
    };

    return laneMap[lane] || '';
  }

  /**
   * 통계 초기화
   */
  private resetStats(): void {
    this.stats = {
      totalMatches: 0,
      newMatches: 0,
      errors: 0,
      startTime: new Date()
    };
  }

  /**
   * 통계 출력
   */
  private printStats(): void {
    const duration = (new Date().getTime() - this.stats.startTime.getTime()) / 1000;
    console.log('\n========== Collection Stats ==========');
    console.log(`Duration: ${duration.toFixed(2)}s`);
    console.log(`Total matches: ${this.stats.totalMatches}`);
    console.log(`New matches: ${this.stats.newMatches}`);
    console.log(`Errors: ${this.stats.errors}`);
    console.log(`Rate: ${(this.stats.newMatches / duration).toFixed(2)} matches/sec`);
    console.log('=====================================\n');
  }

  /**
   * 실행 상태 반환
   */
  isCollecting(): boolean {
    return this.isRunning;
  }

  /**
   * 현재 통계 반환
   */
  getStats(): CollectionStats {
    return { ...this.stats };
  }

  /**
   * 종료
   */
  async shutdown(): Promise<void> {
    console.log('[Collector] Shutting down...');
    this.patchDetector.stopMonitoring();
    await this.db.close();
    console.log('[Collector] Shutdown complete');
  }
}

// CLI 실행용
if (require.main === module) {
  const collector = new DataCollector();

  async function main() {
    try {
      await collector.initialize();
      await collector.collectAllTiers();
    } catch (error) {
      console.error('[Collector] Fatal error:', error);
      process.exit(1);
    } finally {
      await collector.shutdown();
    }
  }

  main();

  // Graceful shutdown
  process.on('SIGINT', async () => {
    console.log('\n[Collector] Received SIGINT, shutting down...');
    await collector.shutdown();
    process.exit(0);
  });
}
