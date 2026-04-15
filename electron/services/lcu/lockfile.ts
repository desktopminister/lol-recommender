import fs from 'fs';
import path from 'path';
import os from 'os';

export interface LCUCredentials {
  processName: string;
  pid: number;
  port: number;
  password: string;
  protocol: string;
}

export class LockfileParser {
  private lockfilePaths: string[];
  private currentLockfilePath: string | null = null;

  constructor() {
    // Windows 기준 LOL lockfile 경로 (여러 가능성 확인)
    this.lockfilePaths = [
      // 표준 설치 경로
      path.join('C:', 'Riot Games', 'League of Legends', 'lockfile'),
      // 로컬 데이터 경로 (일부 설치)
      path.join(os.homedir(), 'AppData', 'Local', 'Riot Games', 'League of Legends', 'lockfile'),
      // 다른 드라이브 가능성
      path.join('D:', 'Riot Games', 'League of Legends', 'lockfile'),
      path.join('E:', 'Riot Games', 'League of Legends', 'lockfile'),
    ];
  }

  /**
   * lockfile 경로 찾기
   */
  private findLockfilePath(): string | null {
    for (const lockfilePath of this.lockfilePaths) {
      if (fs.existsSync(lockfilePath)) {
        console.log('[Lockfile] Found at:', lockfilePath);
        this.currentLockfilePath = lockfilePath;
        return lockfilePath;
      }
    }
    this.currentLockfilePath = null;
    return null;
  }

  /**
   * lockfile 존재 여부 확인
   */
  exists(): boolean {
    return this.findLockfilePath() !== null;
  }

  /**
   * lockfile 파싱
   * 형식: LeagueClient:pid:port:password:protocol
   */
  parse(): LCUCredentials | null {
    try {
      const lockfilePath = this.findLockfilePath();
      if (!lockfilePath) {
        return null;
      }

      // lockfile 읽기 (UTF-8)
      const content = fs.readFileSync(lockfilePath, 'utf-8');
      const parts = content.split(':');

      if (parts.length !== 5) {
        console.error('[Lockfile] Invalid format:', content);
        return null;
      }

      const [processName, pidStr, portStr, password, protocol] = parts;

      return {
        processName,
        pid: parseInt(pidStr, 10),
        port: parseInt(portStr, 10),
        password,
        protocol
      };
    } catch (error) {
      console.error('[Lockfile] Parse error:', error);
      return null;
    }
  }

  /**
   * lockfile 변경 감시
   */
  watch(callback: (exists: boolean, credentials?: LCUCredentials) => void): () => void {
    let lastContent: string | null = null;
    let lastLockfilePath: string | null = null;

    const checkLockfile = () => {
      try {
        const lockfilePath = this.findLockfilePath();
        const exists = lockfilePath !== null;

        if (!exists) {
          if (lastContent !== null) {
            lastContent = null;
            lastLockfilePath = null;
            callback(false);
          }
          return;
        }

        const content = fs.readFileSync(lockfilePath, 'utf-8');

        if (content !== lastContent || lockfilePath !== lastLockfilePath) {
          lastContent = content;
          lastLockfilePath = lockfilePath;
          const credentials = this.parse();
          if (credentials) {
            callback(true, credentials);
          }
        }
      } catch (error) {
        console.error('[Lockfile] Watch error:', error);
      }
    };

    // 초기 체크
    checkLockfile();

    // 1초마다 체크
    const interval = setInterval(checkLockfile, 1000);

    return () => {
      clearInterval(interval);
    };
  }

  /**
   * lockfile 경로 반환
   */
  getPath(): string | null {
    if (this.currentLockfilePath) {
      return this.currentLockfilePath;
    }
    return this.findLockfilePath();
  }
}
