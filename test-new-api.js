// 새로운 Riot API 테스트
const axios = require('axios');

// .env 파일 로드
require('dotenv').config();

const API_KEY = process.env.RIOT_API_KEY;

console.log('=== New Riot API Test ===');
console.log('API Key:', API_KEY ? API_KEY.substring(0, 15) + '...' : 'NOT FOUND');

async function testNewAPI() {
  try {
    // 테스트 1: League Entries (티어 목록)
    console.log('\n1. Testing League Entries API...');
    const leagueRes = await axios.get(
      'https://kr.api.riotgames.com/lol/league-exp/v4/entries/RANKED_SOLO_5x5/CHALLENGER/I',
      { headers: { 'X-Riot-Token': API_KEY } }
    );
    console.log('✓ League Entries works. Found', leagueRes.data.length, 'entries');

    if (leagueRes.data.length > 0) {
      const firstEntry = leagueRes.data[0];
      console.log('   First entry keys:', Object.keys(firstEntry));
      console.log('   First entry:', JSON.stringify(firstEntry, null, 2).substring(0, 500));

      // 테스트 2: Summoner by ID (새로운 방법)
      console.log('\n2. Testing Summoner by ID (new endpoint)...');
      const summonerRes = await axios.get(
        `https://kr.api.riotgames.com/lol/summoner/v4/summoners/${firstEntry.summonerId}`,
        { headers: { 'X-Riot-Token': API_KEY } }
      );
      console.log('✓ Summoner by ID works!');
      console.log('   Name:', summonerRes.data.name);
      console.log('   Level:', summonerRes.data.summonerLevel);
      console.log('   PUUID:', summonerRes.data.puuid.substring(0, 15) + '...');

      // 테스트 3: Match List by PUUID
      console.log('\n3. Testing Match List by PUUID...');
      const matchListRes = await axios.get(
        `https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${summonerRes.data.puuid}/ids`,
        {
          headers: { 'X-Riot-Token': API_KEY },
          params: { start: 0, count: 5 }
        }
      );
      console.log('✓ Match List works. Found', matchListRes.data.length, 'matches');

      // 테스트 4: Match Details
      if (matchListRes.data.length > 0) {
        console.log('\n4. Testing Match Details...');
        const matchRes = await axios.get(
          `https://asia.api.riotgames.com/lol/match/v5/matches/${matchListRes.data[0]}`,
          { headers: { 'X-Riot-Token': API_KEY } }
        );
        console.log('✓ Match Details works!');
        console.log('   Match ID:', matchRes.data.metadata.matchId);
        console.log('   Game Duration:', Math.floor(matchRes.data.info.gameDuration / 60), 'minutes');
        console.log('   Participants:', matchRes.data.info.participants.length);
      }
    }

    console.log('\n=== All API tests passed! ===');
    console.log('Ready to start data collection.');

  } catch (error) {
    console.error('\n=== Error ===');
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    } else {
      console.error('Error:', error.message);
    }
    process.exit(1);
  }
}

testNewAPI();
