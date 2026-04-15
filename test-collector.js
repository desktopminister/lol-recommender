// 간단한 데이터 수집 테스트
const axios = require('axios');
const fs = require('fs');
const path = require('path');

// .env 파일 로드
require('dotenv').config();

const API_KEY = process.env.RIOT_API_KEY;
const PLATFORM = process.env.RIOT_PLATFORM || 'kr';
const REGION = process.env.RIOT_REGION || 'asia';

if (!API_KEY) {
  console.error('RIOT_API_KEY is not set in .env file');
  process.exit(1);
}

console.log('=== LOL Draft Recommender - Data Collection Test ===');
console.log('API Key:', API_KEY.substring(0, 10) + '...');
console.log('Platform:', PLATFORM);
console.log('Region:', REGION);

// 간단한 API 테스트
async function testAPI() {
  try {
    // 현재 패치 확인
    const versionRes = await axios.get('https://ddragon.leagueoflegends.com/api/versions.json');
    console.log('\nCurrent Patch:', versionRes.data[0]);

    // 챔피언 데이터 확인
    const champRes = await axios.get(
      `https://ddragon.leagueoflegends.com/cdn/${versionRes.data[0]}/data/ko_KR/champion.json`
    );
    const champions = Object.keys(champRes.data.data);
    console.log('Total Champions:', champions.length);

    // Riot API 테스트 - Challenger 티어
    console.log('\n=== Testing Riot API ===');
    const leagueRes = await axios.get(
      `https://${PLATFORM}.api.riotgames.com/lol/league-exp/v4/entries/RANKED_SOLO_5x5/CHALLENGER/I`,
      {
        headers: { 'X-Riot-Token': API_KEY }
      }
    );
    console.log('Challenger League entries:', leagueRes.data.length);

    if (leagueRes.data.length > 0) {
      const firstSummoner = leagueRes.data[0];
      console.log('\nFirst summoner:', firstSummoner.summonerName);
      console.log('LP:', firstSummoner.leaguePoints);

      // 소환사 정보 가져오기
      const summonerRes = await axios.get(
        `https://${PLATFORM}.api.riotgames.com/lol/summoner/v4/summoners/${firstSummoner.summonerId}`,
        {
          headers: { 'X-Riot-Token': API_KEY }
        }
      );
      console.log('Summoner Level:', summonerRes.data.summonerLevel);

      // 최근 매치 목록
      const matchListRes = await axios.get(
        `https://${REGION}.api.riotgames.com/lol/match/v5/matches/by-puuid/${summonerRes.data.puuid}/ids`,
        {
          headers: { 'X-Riot-Token': API_KEY },
          params: { start: 0, count: 5, type: 'ranked' }
        }
      );
      console.log('\nRecent matches:', matchListRes.data.length);

      if (matchListRes.data.length > 0) {
        // 첫 번째 매치 상세 정보
        const matchRes = await axios.get(
          `https://${REGION}.api.riotgames.com/lol/match/v5/matches/${matchListRes.data[0]}`,
          {
            headers: { 'X-Riot-Token': API_KEY }
          }
        );
        console.log('\nFirst match details:');
        console.log('  Game ID:', matchRes.data.metadata.matchId);
        console.log('  Duration:', Math.floor(matchRes.data.info.gameDuration / 60), 'minutes');
        console.log('  Participants:', matchRes.data.info.participants.length);

        // 매치 데이터 저장 테스트
        const dbDir = path.join(__dirname, 'database');
        if (!fs.existsSync(dbDir)) {
          fs.mkdirSync(dbDir, { recursive: true });
        }

        const matchData = {
          patch: versionRes.data[0],
          collected: new Date().toISOString(),
          totalMatches: 1,
          match: {
            id: matchRes.data.metadata.matchId,
            duration: matchRes.data.info.gameDuration,
            participants: matchRes.data.info.participants.map((p) => ({
              championId: p.championId,
              win: p.win,
              lane: p.lane,
              tier: 'CHALLENGER'
            }))
          }
        };

        fs.writeFileSync(
          path.join(dbDir, 'test_match.json'),
          JSON.stringify(matchData, null, 2)
        );
        console.log('\n✓ Test match data saved to database/test_match.json');
      }
    }

    console.log('\n=== Test completed successfully! ===');
    console.log('Your API key is working correctly.');
    console.log('Ready to start full data collection.');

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

testAPI();
