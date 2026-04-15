// 패치별 데이터 수집 스크립트
const axios = require('axios');
const fs = require('fs');
const path = require('path');

require('dotenv').config();

const API_KEY = process.env.RIOT_API_KEY;

// 티어 설정 (Diamond + Emerald)
const TIERS = [
  { name: 'DIAMOND', division: 'I', maxMatches: 5000 },
  { name: 'DIAMOND', division: 'II', maxMatches: 5000 },
  { name: 'DIAMOND', division: 'III', maxMatches: 5000 },
  { name: 'DIAMOND', division: 'IV', maxMatches: 5000 },
  { name: 'EMERALD', division: 'I', maxMatches: 5000 },
  { name: 'EMERALD', division: 'II', maxMatches: 5000 },
  { name: 'EMERALD', division: 'III', maxMatches: 5000 },
  { name: 'EMERALD', division: 'IV', maxMatches: 5000 }
];

let currentPatch = null;
let stats = {
  totalMatches: 0,
  byTier: {},
  skipped: 0,
  errors: 0,
  startTime: Date.now()
};

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function makeRequest(url) {
  await delay(100);
  try {
    const res = await axios.get(url, {
      headers: { 'X-Riot-Token': API_KEY },
      timeout: 15000
    });
    return res.data;
  } catch (e) {
    if (e.response?.status === 429) {
      console.log('  Rate limited, waiting 2s...');
      await delay(2000);
      return makeRequest(url);
    }
    throw e;
  }
}

async function getCurrentPatch() {
  const versions = await axios.get('https://ddragon.leagueoflegends.com/api/versions.json');
  return versions.data[0];
}

async function collectTierData(tierConfig) {
  const tierKey = `${tierConfig.name}_${tierConfig.division}`;
  console.log(`\n=== Collecting ${tierKey} ===`);

  stats.byTier[tierKey] = { matches: 0, skipped: 0, alreadyExisted: 0 };

  // 폴더 생성
  const tierDir = path.join(__dirname, 'database', currentPatch, 'matches', tierKey);
  if (!fs.existsSync(tierDir)) {
    fs.mkdirSync(tierDir, { recursive: true });
  }

  // 이미 수집된 매치 ID 로드
  const existingFiles = fs.existsSync(tierDir) ? fs.readdirSync(tierDir) : [];
  const existingMatchIds = new Set(existingFiles.map(f => f.replace('.json', '')));
  if (existingMatchIds.size > 0) {
    console.log(` Found ${existingMatchIds.size} existing matches`);
  }
  
  try {
    // League Entries 가져오기
    const divisionPath = `/${tierConfig.division}`;
    let page = 1;
    let allEntries = [];
    
    while (allEntries.length < 100 && page <= 5) {
      try {
        const url = `https://kr.api.riotgames.com/lol/league-exp/v4/entries/RANKED_SOLO_5x5/${tierConfig.name}${divisionPath}?page=${page}`;
        const entries = await makeRequest(url);
        
        if (!entries || entries.length === 0) break;
        
        // puuid가 있는 엔트리만 필터링
        const validEntries = entries.filter(e => e.puuid);
        allEntries.push(...validEntries);
        
        console.log(`  Page ${page}: +${validEntries.length} entries (total: ${allEntries.length})`);
        
        if (entries.length < 50) break;
        page++;
      } catch (e) {
        console.log(`  Error fetching page ${page}: ${e.message}`);
        break;
      }
    }
    
    console.log(`  Total valid entries: ${allEntries.length}`);
    
  // 상위 50명의 매치 수집
  const topPlayers = allEntries.slice(0, 50);
  let matchesCollected = existingMatchIds.size;  // 이미 수집된 수로 시작
  const processedMatchIds = new Set(existingMatchIds);  // 기존 ID 포함
    
    for (let i = 0; i < topPlayers.length && matchesCollected < tierConfig.maxMatches; i++) {
      const player = topPlayers[i];
      
      try {
        // 최근 매치 목록
        const matchIds = await makeRequest(
          `https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${player.puuid}/ids?start=0&count=20`
        );
        
        if (matchIds.length === 0) continue;
        
        // 각 매치 확인 및 수집
        for (const matchId of matchIds) {
          if (processedMatchIds.has(matchId)) continue;
          if (matchesCollected >= tierConfig.maxMatches) break;
          
          try {
            const match = await makeRequest(
              `https://asia.api.riotgames.com/lol/match/v5/matches/${matchId}`
            );
            
            // 패치 확인 - 현재 메이저 패치만 수집 (예: 16.7.x)
            const matchPatch = match.info.gameVersion;
            const currentMajorPatch = currentPatch.split('.').slice(0, 2).join('.'); // "16.7"
            const matchMajorPatch = matchPatch.split('.').slice(0, 2).join('.'); // "16.7" from "16.7.760.9485"
            
        // 이미 수집된 매치인지 확인
        if (existingMatchIds.has(matchId)) {
          stats.byTier[tierKey].alreadyExisted++;
          processedMatchIds.add(matchId);
          continue;
        }

        if (matchMajorPatch !== currentMajorPatch) {
          stats.skipped++;
          stats.byTier[tierKey].skipped++;
          processedMatchIds.add(matchId);
          continue;
        }
            
            // 현재 패치 매치 저장
            const matchData = {
              id: matchId,
              tier: tierKey,
              patch: matchPatch,
              gameCreation: match.info.gameCreation,
              gameDuration: match.info.gameDuration,
              participants: match.info.participants.map(p => ({
                championId: p.championId,
                win: p.win,
                lane: p.lane || p.teamPosition,
                kills: p.kills,
                deaths: p.deaths,
                assists: p.assists
              }))
            };
            
            fs.writeFileSync(
              path.join(tierDir, `${matchId}.json`),
              JSON.stringify(matchData, null, 2)
            );
            
            processedMatchIds.add(matchId);
            matchesCollected++;
            stats.totalMatches++;
            stats.byTier[tierKey].matches++;
            
            if (matchesCollected % 100 === 0) {
              console.log(`    → Progress: ${matchesCollected}/${tierConfig.maxMatches}`);
            }
          } catch (e) {
            stats.errors++;
          }
        }
      } catch (e) {
        console.log(`  Error processing player: ${e.message}`);
      }
    }
    
  console.log(` ✓ Collected ${matchesCollected} matches for ${tierKey}`);
  console.log(` Skipped (other patch): ${stats.byTier[tierKey].skipped}`);
  console.log(` Already existed: ${stats.byTier[tierKey].alreadyExisted || 0}`);
    
  } catch (error) {
    console.error(`  ✗ Error collecting ${tierKey}:`, error.message);
    stats.errors++;
  }
}

async function main() {
  console.log('=== LOL Draft Recommender - Patch Data Collection ===\n');
  
  // 현재 패치 확인
  console.log('Fetching current patch...');
  currentPatch = await getCurrentPatch();
  console.log(`✓ Current patch: ${currentPatch}\n`);
  
  // 폴더 구조 생성
  const baseDir = path.join(__dirname, 'database', currentPatch, 'matches');
  if (!fs.existsSync(baseDir)) {
    fs.mkdirSync(baseDir, { recursive: true });
  }
  
  // 각 티어별 수집
  for (const tier of TIERS) {
    await collectTierData(tier);
  }
  
  // 결과 저장
  const result = {
    collectedAt: new Date().toISOString(),
    patch: currentPatch,
    duration: (Date.now() - stats.startTime) / 1000,
    totalMatches: stats.totalMatches,
    skippedOtherPatch: stats.skipped,
    errors: stats.errors,
    byTier: stats.byTier
  };
  
  fs.writeFileSync(
    path.join(__dirname, 'database', currentPatch, 'collection_summary.json'),
    JSON.stringify(result, null, 2)
  );
  
  console.log('\n=== Collection Complete ===');
  console.log(`Patch: ${currentPatch}`);
  console.log(`Total matches: ${result.totalMatches}`);
  console.log(`Skipped (other patch): ${result.skippedOtherPatch}`);
  console.log(`Duration: ${result.duration.toFixed(1)}s`);
  console.log(`Errors: ${result.errors}`);
  console.log(`\nData saved to: database/${currentPatch}/`);
}

main().catch(console.error);
