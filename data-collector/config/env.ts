import path from 'path';
import fs from 'fs';

// .env 파일 로드 (Electron 환경에서도 동작하도록)
function loadEnvFile(): void {
  const envPath = path.join(process.cwd(), '.env');
  
  if (!fs.existsSync(envPath)) {
    console.warn('[Config] .env file not found, using default values');
    return;
  }

  const content = fs.readFileSync(envPath, 'utf-8');
  const lines = content.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const [key, ...valueParts] = trimmed.split('=');
    if (key && valueParts.length > 0) {
      const value = valueParts.join('=').trim();
      // 따옴표 제거
      const cleanValue = value.replace(/^["']|["']$/g, '');
      process.env[key] = cleanValue;
    }
  }
}

// 초기 로드
loadEnvFile();

export const config = {
  riot: {
    apiKey: process.env.RIOT_API_KEY || '',
    platform: process.env.RIOT_PLATFORM || 'kr',
    region: process.env.RIOT_REGION || 'asia',
    baseUrl: `https://${process.env.RIOT_PLATFORM || 'kr'}.api.riotgames.com`,
    regionUrl: `https://${process.env.RIOT_REGION || 'asia'}.api.riotgames.com`,
    rateLimits: {
      // Personal Key 기준 (Production Key는 더 높음)
      requestsPerSecond: 20,
      requestsPer2Minutes: 100
    }
  },
  database: {
    path: process.env.DB_PATH || './database/lol_stats.db'
  },
  collection: {
    matchesPerDay: parseInt(process.env.MATCHES_PER_DAY || '2000', 10),
    minTier: process.env.MIN_TIER || 'EMERALD'
  },
  patch: {
    checkIntervalHours: parseInt(process.env.PATCH_CHECK_INTERVAL_HOURS || '1', 10)
  }
};

// 설정 검증
export function validateConfig(): string[] {
  const errors: string[] = [];

  if (!config.riot.apiKey) {
    errors.push('RIOT_API_KEY is required');
  }

  if (!config.riot.apiKey.startsWith('RGAPI-')) {
    errors.push('RIOT_API_KEY should start with RGAPI-');
  }

  return errors;
}
