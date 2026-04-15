// 티어별 데이터 수집 스크립트
const axios = require('axios');
const fs = require('fs');
const path = require('path');

require('dotenv').config();

const API_KEY = process.env.RIOT_API_KEY;

const dbDir = path.join(__dirname, 'database');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// 티어 설정 (Divisions: I=1, II=2, III=3, IV=4)
const TIERS = [
  { name: 'CHALLENGER', division: null, maxMatches: 5000 },
  { name: 'GRANDMASTER', division: null, maxMatches: 5000 },
  { name: 'MASTER', division: null, maxMatches: 10000 },
  { name: 'DIAMOND', division: 'I', maxMatches: 5000 },
  { name: 'DIAMOND', division: 'II', maxMatches: 5000 },
  { name: 'DIAMOND', division: 'III', maxMatches: 5000 },
  { name: 'DIAMOND', division: 'IV', maxMatches: 5000 },
  { name: 'EMERALD', division: 'I', maxMatches: 5000 },
  { name: 'EMERALD', division: 'II', maxMatches: 5000 },
  { name: 'EMERALD', division: 'III', maxMatches: 5000 },
  { name: 'EMERALD', division: 'IV', maxMatches: 5000 }
];

const stats = {
  totalMatches: 0,
  byTier: {},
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

async function collectTierData(tierConfig) {
  const tierKey = `${tierConfig.name}${tierConfig.division ? '_' + tierConfig.division : ''}`;
  console.log(`\n=== Collecting ${tierKey} ===`);
  
  stats.byTier[tierKey] = { matches: 0, errors: 0 };
  
  try {
    // League Entries 가져오기
    const divisionPath = tierConfig.division ? `/${tierConfig.division}` : '';
    let page = 1;
    let allEntries = [];
    
    while (allEntries.length < 100) {
      try {
        const url = `https://kr.api.riotgames.com/lol/league-exp/v4/entries/RANKED_SOLO_5x5/${tierConfig.name}${divisionPath}?page=${page}`;
        const entries = await makeRequest(url);
        
        if (!entries || entries.length === 0) break;
        
        allEntries.push(...entries);
        console.log(`  Page ${page}: +${entries.length} entries (total: ${allEntries.length})`);
        
        if (entries.length < 50) break;
        page++;
        
        if (page > 5) break; // 최대 5페이지만
      } catch (e) {
        console.log(`  Error fetching page ${page}: ${e.message}`);
        break;
      }
    }
    
    console.log(`  Total entries: ${allEntries.length}`);
    
    // 상위 50명의 매치 수집
    const topPlayers = allEntries.slice(0, 50);
    let matchesCollected = 0;
    const processedMatchIds = new Set();
    
    for (let i = 0; i < topPlayers.length && matchesCollected < tierConfig.maxMatches; i++) {
      const player = topPlayers[i];
      
      if (!player.puuid) {
        console.log(`  [${i+1}/${topPlayers.length}] No PUUID`);
        continue;
      }
      
      try {
        // 최근 매치 목록
        const matchIds = await makeRequest(
          `https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${player.puuid}/ids?start=0&count=20`
        );
        
        if (matchIds.length === 0) continue;
        
        console.log(`  [${i+1}/${topPlayers.length}] ${matchIds.length} matches found`);
        
        // 매치 상세 정보 수집
        for (const matchId of matchIds) {
          if (processedMatchIds.has(matchId)) continue;
          if (matchesCollected >= tierConfig.maxMatches) break;
          
          try {
            const match = await makeRequest(
              `https://asia.api.riotgames.com/lol/match/v5/matches/${matchId}`
            );
            
            // 패치 확인 (현재 패치만)
            const patch = match.info.gameVersion;
            
            // 매치 데이터 저장
            const matchData = {
              id: matchId,
              tier: tierKey,
              patch: patch,
              gameCreation: match.info.gameCreation,
              gameDuration: match.info.gameDuration,
              participants: match.info.participants.map(p => ({
                championId: p.championId,
                win: p.win,
                lane: p.lane || p.teamPosition,
                kills: p.kills,
                deaths: p.deaths,
                assists: p.assists,
                goldEarned: p.goldEarned,
                totalDamage: p.totalDamageDealtToChampions
              }))
            };
            
            // 파일로 저장
            const fileName = `${tierKey}_${matchId}.json`;
            fs.writeFileSync(
              path.join(dbDir, 'matches', fileName),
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
            stats.byTier[tierKey].errors++;
          }
        }
      } catch (e) {
        console.log(`  Error processing player: ${e.message}`);
      }
    }
    
    console.log(`  ✓ Collected ${matchesCollected} matches for ${tierKey}`);
    
  } catch (error) {
    console.error(`  ✗ Error collecting ${tierKey}:`, error.message);
    stats.errors++;
  }
}

async function main() {
  console.log('=== KR Server Tier Data Collection ===');
  console.log('Tiers:', TIERS.map(t => `${t.name}${t.division ? '_' + t.division : ''}`).join(', '));
  console.log('Expected total:', TIERS.reduce((a, b) => a + b.maxMatches, 0), 'matches\n');
  
  // matches 디렉토리 생성
  const matchesDir = path.join(dbDir, 'matches');
  if (!fs.existsSync(matchesDir)) {
    fs.mkdirSync(matchesDir, { recursive: true });
  }
  
  // 각 티어별 수집
  for (const tier of TIERS) {
    await collectTierData(tier);
  }
  
  // 결과 저장
  const result = {
    collectedAt: new Date().toISOString(),
    duration: (Date.now() - stats.startTime) / 1000,
    totalMatches: stats.totalMatches,
    errors: stats.errors,
    byTier: stats.byTier
  };
  
  fs.writeFileSync(
    path.join(dbDir, 'collection_summary.json'),
    JSON.stringify(result, null, 2)
  );
  
  console.log('\n=== Collection Complete ===');
  console.log(`Total matches: ${result.totalMatches}`);
  console.log(`Duration: ${result.duration.toFixed(1)}s`);
  console.log(`Errors: ${result.errors}`);
  console.log(`\nBy Tier:`);
  Object.entries(result.byTier).forEach(([tier, data]) => {
    console.log(`  ${tier}: ${data.matches} matches`);
  });
}

main().catch(console.error);
