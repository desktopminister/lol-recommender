// 간단한 API 테스트
const axios = require('axios');

// .env 파일 로드
require('dotenv').config();

const API_KEY = process.env.RIOT_API_KEY;

console.log('=== Simple API Test ===');
console.log('API Key:', API_KEY ? API_KEY.substring(0, 15) + '...' : 'NOT FOUND');

async function testBasicAPI() {
  try {
    // 테스트 1: Data Dragon (인증 필요 없음)
    console.log('\n1. Testing Data Dragon (no auth required)...');
    const versions = await axios.get('https://ddragon.leagueoflegends.com/api/versions.json');
    console.log('✓ Data Dragon works. Latest version:', versions.data[0]);

    // 테스트 2: Riot API Status
    console.log('\n2. Testing Riot API Status...');
    const status = await axios.get('https://kr.api.riotgames.com/lol/status/v4/platformData', {
      headers: { 'X-Riot-Token': API_KEY }
    });
    console.log('✓ API Status works. Server status:', status.data.status.status);

    // 테스트 3: Summoner API (by name)
    console.log('\n3. Testing Summoner API...');
    try {
      const summoner = await axios.get(
        'https://kr.api.riotgames.com/lol/summoner/v4/summoners/by-name/Hide%20on%20bush',
        { headers: { 'X-Riot-Token': API_KEY } }
      );
      console.log('✓ Summoner API works. Found:', summoner.data.name);
      console.log('  Level:', summoner.data.summonerLevel);
      console.log('  PUUID:', summoner.data.puuid.substring(0, 20) + '...');

      // 테스트 4: Match List
      console.log('\n4. Testing Match List API...');
      const matches = await axios.get(
        `https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${summoner.data.puuid}/ids`,
        {
          headers: { 'X-Riot-Token': API_KEY },
          params: { start: 0, count: 5 }
        }
      );
      console.log('✓ Match List API works. Found', matches.data.length, 'matches');

      if (matches.data.length > 0) {
        // 테스트 5: Match Details
        console.log('\n5. Testing Match Details API...');
        const match = await axios.get(
          `https://asia.api.riotgames.com/lol/match/v5/matches/${matches.data[0]}`,
          { headers: { 'X-Riot-Token': API_KEY } }
        );
        console.log('✓ Match Details API works.');
        console.log('  Match ID:', match.data.metadata.matchId);
        console.log('  Game Duration:', Math.floor(match.data.info.gameDuration / 60), 'minutes');
        console.log('  Participants:', match.data.info.participants.length);
      }

    } catch (e) {
      console.error('✗ Summoner API failed:', e.response?.status, e.response?.data?.status?.message);
    }

    console.log('\n=== All tests completed ===');

  } catch (error) {
    console.error('\n=== Error ===');
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    } else {
      console.error('Error:', error.message);
    }
  }
}

testBasicAPI();
