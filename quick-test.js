// 빠른 API 테스트
const axios = require('axios');
require('dotenv').config();

const API_KEY = process.env.RIOT_API_KEY;

async function quickTest() {
  try {
    // League Entries에서 puuid 확인
    console.log('Testing League Entries (with puuid)...');
    const res = await axios.get(
      'https://kr.api.riotgames.com/lol/league-exp/v4/entries/RANKED_SOLO_5x5/CHALLENGER/I',
      { headers: { 'X-Riot-Token': API_KEY } }
    );
    
    console.log('✓ Got', res.data.length, 'entries');
    
    if (res.data.length > 0) {
      const entry = res.data[0];
      console.log('✓ Entry has puuid:', !!entry.puuid);
      console.log('  PUUID:', entry.puuid?.substring(0, 20) + '...');
      
      // Match List 테스트
      console.log('\nTesting Match List...');
      const matches = await axios.get(
        `https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${entry.puuid}/ids`,
        {
          headers: { 'X-Riot-Token': API_KEY },
          params: { start: 0, count: 3 }
        }
      );
      console.log('✓ Got', matches.data.length, 'matches');
      
      if (matches.data.length > 0) {
        // Match Details 테스트
        console.log('\nTesting Match Details...');
        const match = await axios.get(
          `https://asia.api.riotgames.com/lol/match/v5/matches/${matches.data[0]}`,
          { headers: { 'X-Riot-Token': API_KEY } }
        );
        console.log('✓ Match loaded!');
        console.log('  Game duration:', Math.floor(match.data.info.gameDuration / 60), 'minutes');
        console.log('  Participants:', match.data.info.participants.length);
        
        console.log('\n=== All tests passed! Starting collection... ===');
        return true;
      }
    }
    return false;
  } catch (error) {
    console.error('Error:', error.response?.status, error.response?.data?.status?.message);
    return false;
  }
}

quickTest();
