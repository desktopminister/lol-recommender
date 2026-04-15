// 간단한 데이터 수집 스크립트
const axios = require('axios');
const fs = require('fs');
const path = require('path');

require('dotenv').config();

const API_KEY = process.env.RIOT_API_KEY;

// 데이터 저장
const dbDir = path.join(__dirname, 'database');
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const stats = {
  matches: [],
  startTime: Date.now()
};

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function makeRequest(url) {
  await delay(100); // rate limit
  try {
    const res = await axios.get(url, {
      headers: { 'X-Riot-Token': API_KEY },
      timeout: 10000
    });
    return res.data;
  } catch (e) {
    if (e.response?.status === 429) {
      console.log('Rate limited, waiting...');
      await delay(2000);
      return makeRequest(url);
    }
    throw e;
  }
}

async function collectData() {
  console.log('=== Starting Data Collection ===\n');
  
  try {
    // Challenger 티어 수집
    console.log('Fetching Challenger league entries...');
    const entries = await makeRequest(
      'https://kr.api.riotgames.com/lol/league-exp/v4/entries/RANKED_SOLO_5x5/CHALLENGER/I?page=1'
    );
    console.log(`✓ Found ${entries.length} entries\n`);
    
    // 상위 30명만
    const topPlayers = entries.slice(0, 30);
    
    for (let i = 0; i < topPlayers.length; i++) {
      const player = topPlayers[i];
      console.log(`[${i+1}/30] Processing player: ${player.leaguePoints} LP`);
      
      if (!player.puuid) {
        console.log('  ✗ No PUUID');
        continue;
      }
      
      try {
        // 최근 매치 목록
        const matchIds = await makeRequest(
          `https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${player.puuid}/ids?start=0&count=10`
        );
        console.log(`  ✓ Found ${matchIds.length} matches`);
        
        // 각 매치 상세 정보
        for (const matchId of matchIds.slice(0, 5)) {
          try {
            const match = await makeRequest(
              `https://asia.api.riotgames.com/lol/match/v5/matches/${matchId}`
            );
            
            // 간단한 매치 데이터 저장
            const matchData = {
              id: matchId,
              patch: match.info.gameVersion,
              duration: match.info.gameDuration,
              tier: 'CHALLENGER',
              participants: match.info.participants.map(p => ({
                championId: p.championId,
                win: p.win,
                lane: p.lane || p.teamPosition,
                kills: p.kills,
                deaths: p.deaths,
                assists: p.assists
              }))
            };
            
            stats.matches.push(matchData);
            
            // 진행 상황
            if (stats.matches.length % 10 === 0) {
              console.log(`  → Total matches: ${stats.matches.length}`);
            }
          } catch (e) {
            console.log(`  ✗ Match ${matchId}: ${e.response?.status}`);
          }
        }
      } catch (e) {
        console.log(`  ✗ Error: ${e.message}`);
      }
    }
    
    // 결과 저장
    const result = {
      collectedAt: new Date().toISOString(),
      totalMatches: stats.matches.length,
      duration: (Date.now() - stats.startTime) / 1000,
      data: stats.matches
    };
    
    fs.writeFileSync(
      path.join(dbDir, 'challenger_matches.json'),
      JSON.stringify(result, null, 2)
    );
    
    console.log('\n=== Collection Complete ===');
    console.log(`Total matches: ${result.totalMatches}`);
    console.log(`Duration: ${result.duration.toFixed(1)}s`);
    console.log(`Saved to: database/challenger_matches.json`);
    
  } catch (error) {
    console.error('Error:', error.message);
  }
}

collectData();
