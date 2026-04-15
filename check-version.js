// 버전 확인 스크립트
const axios = require('axios');

require('dotenv').config();

const API_KEY = process.env.RIOT_API_KEY;

async function checkVersion() {
  console.log('=== Version Check ===\n');
  
  // 1. Data Dragon 버전
  console.log('1. Data Dragon Versions:');
  const versions = await axios.get('https://ddragon.leagueoflegends.com/api/versions.json');
  console.log('   Latest:', versions.data[0]);
  console.log('   Top 5:', versions.data.slice(0, 5).join(', '));
  
  // 2. 실제 매치의 gameVersion 확인
  console.log('\n2. Sample Match gameVersion:');
  
  // Challenger 티어에서 한 명 가져오기
  const entries = await axios.get(
    'https://kr.api.riotgames.com/lol/league-exp/v4/entries/RANKED_SOLO_5x5/CHALLENGER/I?page=1',
    { headers: { 'X-Riot-Token': API_KEY } }
  );
  
  if (entries.data.length > 0 && entries.data[0].puuid) {
    const puuid = entries.data[0].puuid;
    
    // 최근 매치 하나 가져오기
    const matchIds = await axios.get(
      `https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=1`,
      { headers: { 'X-Riot-Token': API_KEY } }
    );
    
    if (matchIds.data.length > 0) {
      const matchId = matchIds.data[0];
      console.log('   Match ID:', matchId);
      
      const match = await axios.get(
        `https://asia.api.riotgames.com/lol/match/v5/matches/${matchId}`,
        { headers: { 'X-Riot-Token': API_KEY } }
      );
      
      console.log('   gameVersion:', match.data.info.gameVersion);
      console.log('   gameCreation:', new Date(match.data.info.gameCreation).toISOString());
    }
  }
  
  console.log('\n=== Note ===');
  console.log('Data Dragon version format: "16.7.1" (major.minor.patch)');
  console.log('Match gameVersion format: "16.7.1" or full build number');
  console.log('Your mentioned version: "16.7.758.4427" appears to be game client build');
  console.log('We should use "16.7.1" for comparison');
}

checkVersion().catch(console.error);
