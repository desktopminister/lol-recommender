import axios, { AxiosInstance, AxiosError } from 'axios';
import { config } from '../../config/env';

export interface RateLimitInfo {
  remaining: number;
  retryAfter: number;
}

export class RiotAPIClient {
  private client: AxiosInstance;
  private lastRequestTime: number = 0;
  private requestQueue: Array<() => Promise<void>> = [];
  private processing: boolean = false;

  constructor() {
    this.client = axios.create({
      headers: {
        'X-Riot-Token': config.riot.apiKey
      },
      timeout: 10000
    });

    // 응답 인터셉터 (rate limit 헤더 처리)
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        if (error.response?.status === 429) {
          // Rate limit exceeded
          const retryAfter = parseInt(error.response.headers['retry-after'] || '1', 10);
          console.log(`[RiotAPI] Rate limited, retrying after ${retryAfter}s`);
          await this.delay(retryAfter * 1000);
          return this.client.request(error.config!);
        }
        throw error;
      }
    );
  }

  /**
   * 요청 지연 처리 (rate limiting)
   */
  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * rate limit 준수하며 요청
   */
  private async makeRequest<T>(url: string): Promise<T> {
    // 최소 요청 간격 계산 (requestsPerSecond 기준)
    const minInterval = 1000 / config.riot.rateLimits.requestsPerSecond;
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;

    if (elapsed < minInterval) {
      await this.delay(minInterval - elapsed);
    }

    this.lastRequestTime = Date.now();

    try {
      const response = await this.client.get<T>(url);
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 404) {
          return null as T;
        }
        if (error.response?.status === 403) {
          throw new Error('API Key is invalid or expired');
        }
        throw new Error(`RiotAPI Error: ${error.response?.status} - ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Account API - Riot ID로 PUUID 조회
   * Account API는 americas/asia/europe 중 하나 사용
   */
  async getAccountByRiotId(gameName: string, tagLine: string): Promise<any> {
    const url = `https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
    return this.makeRequest(url);
  }

  /**
   * League Entries 조회 (티어별)
   * 응답에 puuid가 포함됨 (새로운 API)
   */
  async getLeagueEntries(queue: string, tier: string, division?: string, page: number = 1): Promise<any[]> {
    // Master, Grandmaster, Challenger는 division 없음
    const divisionPath = division ? `/${division}` : '';
    const url = `${config.riot.baseUrl}/lol/league-exp/v4/entries/${queue}/${tier}${divisionPath}?page=${page}`;
    return this.makeRequest(url);
  }

  /**
   * 매치 목록 조회
   */
  async getMatchList(puuid: string, start: number = 0, count: number = 100): Promise<string[]> {
    const url = `${config.riot.regionUrl}/lol/match/v5/matches/by-puuid/${puuid}/ids?start=${start}&count=${count}&type=ranked`;
    return this.makeRequest(url);
  }

  /**
   * 매치 상세 조회
   */
  async getMatch(matchId: string): Promise<any> {
    const url = `${config.riot.regionUrl}/lol/match/v5/matches/${matchId}`;
    return this.makeRequest(url);
  }

  /**
   * 최근 매치 목록 (오늘 기준)
   */
  async getRecentMatches(puuid: string, days: number = 30): Promise<string[]> {
    // 최대 100개만 조회 가능
    const url = `${config.riot.regionUrl}/lol/match/v5/matches/by-puuid/${puuid}/ids?startTime=${this.getTimestampDaysAgo(days)}&type=ranked&start=0&count=100`;
    return this.makeRequest(url);
  }

  /**
   * n일 전 타임스탬프
   */
  private getTimestampDaysAgo(days: number): number {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return Math.floor(date.getTime() / 1000);
  }
}
