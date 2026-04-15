import axios from 'axios';
import { EventEmitter } from 'events';

export interface PatchInfo {
  version: string;
  releaseDate: string;
}

export class PatchDetector extends EventEmitter {
  private currentVersion: string | null = null;
  private checkInterval: NodeJS.Timeout | null = null;

  constructor() {
    super();
  }

  /**
   * Data Dragon에서 최신 버전 확인
   */
  async getCurrentPatch(): Promise<string> {
    try {
      const response = await axios.get('https://ddragon.leagueoflegends.com/api/versions.json');
      const versions: string[] = response.data;
      
      // 첫 번째 버전이 최신
      const latestVersion = versions[0];
      console.log('[PatchDetector] Latest patch:', latestVersion);
      
      return latestVersion;
    } catch (error) {
      console.error('[PatchDetector] Failed to fetch patch:', error);
      throw new Error('Failed to fetch current patch version');
    }
  }

  /**
   * 패치 변경 감지 시작
   */
  async startMonitoring(checkIntervalHours: number = 1): Promise<void> {
    // 초기 패치 확인
    try {
      this.currentVersion = await this.getCurrentPatch();
      console.log('[PatchDetector] Initial patch:', this.currentVersion);
    } catch (error) {
      console.error('[PatchDetector] Failed to get initial patch:', error);
    }

    // 주기적 확인
    const intervalMs = checkIntervalHours * 60 * 60 * 1000;
    this.checkInterval = setInterval(async () => {
      await this.checkForNewPatch();
    }, intervalMs);

    console.log(`[PatchDetector] Monitoring started (interval: ${checkIntervalHours}h)`);
  }

  /**
   * 패치 변경 확인
   */
  private async checkForNewPatch(): Promise<void> {
    try {
      const newVersion = await this.getCurrentPatch();
      
      if (this.currentVersion && this.currentVersion !== newVersion) {
        console.log(`[PatchDetector] Patch changed: ${this.currentVersion} -> ${newVersion}`);
        this.emit('patch-changed', {
          oldVersion: this.currentVersion,
          newVersion: newVersion
        });
      }
      
      this.currentVersion = newVersion;
    } catch (error) {
      console.error('[PatchDetector] Failed to check patch:', error);
    }
  }

  /**
   * 모니터링 중지
   */
  stopMonitoring(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    console.log('[PatchDetector] Monitoring stopped');
  }

  /**
   * 현재 패치 반환
   */
  getCurrentVersion(): string | null {
    return this.currentVersion;
  }

  /**
   * 버전 비교 (v1 > v2 ?)
   */
  static compareVersions(v1: string, v2: string): number {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);
    
    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;
      
      if (p1 > p2) return 1;
      if (p1 < p2) return -1;
    }
    
    return 0;
  }
}
