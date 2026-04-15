// 고급 통계 계산 (카운터픽, 시너지)
const fs = require('fs');
const path = require('path');

const dbDir = path.join(__dirname, 'database');

// 현재 패치 확인
function getCurrentPatchDir() {
  const versions = fs.readdirSync(dbDir);
  const patchDir = versions.find(v => /^\d+\.\d+\.\d+$/.test(v));
  return patchDir ? path.join(dbDir, patchDir) : null;
}

// 모든 매치 로드
function loadAllMatches(patchDir) {
  const matchesDir = path.join(patchDir, 'matches');
  const matches = [];
  
  if (!fs.existsSync(matchesDir)) return matches;
  
  const tiers = fs.readdirSync(matchesDir);
  for (const tier of tiers) {
    const tierDir = path.join(matchesDir, tier);
    if (!fs.statSync(tierDir).isDirectory()) continue;
    
    const files = fs.readdirSync(tierDir).filter(f => f.endsWith('.json'));
    for (const file of files) {
      try {
        const match = JSON.parse(fs.readFileSync(path.join(tierDir, file), 'utf-8'));
        matches.push(match);
      } catch (e) {}
    }
  }
  
  return matches;
}

// 팀 분리 (블루팀: 1-5, 레드팀: 6-10)
function separateTeams(participants) {
  const blueTeam = participants.filter(p => p.teamId === 100 || participants.indexOf(p) < 5);
  const redTeam = participants.filter(p => p.teamId === 200 || participants.indexOf(p) >= 5);
  return { blueTeam, redTeam };
}

// 카운터픽 통계 계산
function calculateCounterStats(matches) {
  const counterStats = {}; // championId -> { opponentId -> { games, wins } }
  
  for (const match of matches) {
    const { blueTeam, redTeam } = separateTeams(match.participants);
    
    // 같은 라인 매치업 분석 (간단화: 전체 팀 구성으로 분석)
    for (const blue of blueTeam) {
      for (const red of redTeam) {
        const blueChamp = blue.championId;
        const redChamp = red.championId;
        
        // 블루팀 관점
        if (!counterStats[blueChamp]) counterStats[blueChamp] = {};
        if (!counterStats[blueChamp][redChamp]) {
          counterStats[blueChamp][redChamp] = { games: 0, wins: 0 };
        }
        counterStats[blueChamp][redChamp].games++;
        if (blue.win) counterStats[blueChamp][redChamp].wins++;
        
        // 레드팀 관점
        if (!counterStats[redChamp]) counterStats[redChamp] = {};
        if (!counterStats[redChamp][blueChamp]) {
          counterStats[redChamp][blueChamp] = { games: 0, wins: 0 };
        }
        counterStats[redChamp][blueChamp].games++;
        if (red.win) counterStats[redChamp][blueChamp].wins++;
      }
    }
  }
  
  // 승률 계산 및 필터링 (최소 10게임)
  const result = {};
  for (const [champId, opponents] of Object.entries(counterStats)) {
    result[champId] = {};
    for (const [oppId, stats] of Object.entries(opponents)) {
      if (stats.games >= 5) {
        result[champId][oppId] = {
          winRate: (stats.wins / stats.games * 100).toFixed(1),
          games: stats.games
        };
      }
    }
  }
  
  return result;
}

// 시너지 통계 계산 (같은 팀)
function calculateSynergyStats(matches) {
  const synergyStats = {}; // champId -> { partnerId -> { games, wins } }
  
  for (const match of matches) {
    const { blueTeam, redTeam } = separateTeams(match.participants);
    
    // 블루팀 시너지
    for (let i = 0; i < blueTeam.length; i++) {
      for (let j = i + 1; j < blueTeam.length; j++) {
        const champ1 = blueTeam[i].championId;
        const champ2 = blueTeam[j].championId;
        const won = blueTeam[i].win;
        
        if (!synergyStats[champ1]) synergyStats[champ1] = {};
        if (!synergyStats[champ1][champ2]) synergyStats[champ1][champ2] = { games: 0, wins: 0 };
        synergyStats[champ1][champ2].games++;
        if (won) synergyStats[champ1][champ2].wins++;
        
        if (!synergyStats[champ2]) synergyStats[champ2] = {};
        if (!synergyStats[champ2][champ1]) synergyStats[champ2][champ1] = { games: 0, wins: 0 };
        synergyStats[champ2][champ1].games++;
        if (won) synergyStats[champ2][champ1].wins++;
      }
    }
    
    // 레드팀 시너지
    for (let i = 0; i < redTeam.length; i++) {
      for (let j = i + 1; j < redTeam.length; j++) {
        const champ1 = redTeam[i].championId;
        const champ2 = redTeam[j].championId;
        const won = redTeam[i].win;
        
        if (!synergyStats[champ1]) synergyStats[champ1] = {};
        if (!synergyStats[champ1][champ2]) synergyStats[champ1][champ2] = { games: 0, wins: 0 };
        synergyStats[champ1][champ2].games++;
        if (won) synergyStats[champ1][champ2].wins++;
        
        if (!synergyStats[champ2]) synergyStats[champ2] = {};
        if (!synergyStats[champ2][champ1]) synergyStats[champ2][champ1] = { games: 0, wins: 0 };
        synergyStats[champ2][champ1].games++;
        if (won) synergyStats[champ2][champ1].wins++;
      }
    }
  }
  
  // 승률 계산 및 필터링
  const result = {};
  for (const [champId, partners] of Object.entries(synergyStats)) {
    result[champId] = {};
    for (const [partnerId, stats] of Object.entries(partners)) {
      if (stats.games >= 5) {
        result[champId][partnerId] = {
          winRate: (stats.wins / stats.games * 100).toFixed(1),
          games: stats.games
        };
      }
    }
  }
  
  return result;
}

// 메인 실행
const patchDir = getCurrentPatchDir();
if (!patchDir) {
  console.error('No patch directory found');
  process.exit(1);
}

console.log(`=== Calculating Advanced Statistics ===\n`);

const matches = loadAllMatches(patchDir);
console.log(`Loaded ${matches.length} matches\n`);

console.log('Calculating counter-pick stats...');
const counterStats = calculateCounterStats(matches);

console.log('Calculating synergy stats...');
const synergyStats = calculateSynergyStats(matches);

// 고급 통계 저장
const advancedStats = {
  calculatedAt: new Date().toISOString(),
  patch: path.basename(patchDir),
  totalMatches: matches.length,
  counterPicks: counterStats,
  synergies: synergyStats
};

fs.writeFileSync(
  path.join(patchDir, 'advanced_stats.json'),
  JSON.stringify(advancedStats, null, 2)
);

// 요약 출력
let counterCount = 0;
for (const champs of Object.values(counterStats)) {
  counterCount += Object.keys(champs).length;
}

let synergyCount = 0;
for (const champs of Object.values(synergyStats)) {
  synergyCount += Object.keys(champs).length;
}

console.log(`\n✓ Advanced stats saved to ${path.basename(patchDir)}/advanced_stats.json`);
console.log(`  Counter-pick matchups: ${counterCount}`);
console.log(`  Synergy pairs: ${synergyCount}`);

// 상위 카운터픽 몇 개 출력
console.log('\n=== Sample Counter Picks ===');
const sampleCounters = [];
for (const [champ, opponents] of Object.entries(counterStats)) {
  for (const [opp, stats] of Object.entries(opponents)) {
    if (stats.games >= 10) {
      sampleCounters.push({ champ, opp, ...stats });
    }
  }
}
sampleCounters.sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate));
for (let i = 0; i < Math.min(10, sampleCounters.length); i++) {
  const c = sampleCounters[i];
  console.log(`  ${c.champ} vs ${c.opp}: ${c.winRate}% (${c.games} games)`);
}

// 상위 시너지 몇 개 출력
console.log('\n=== Sample Synergies ===');
const sampleSynergies = [];
for (const [champ, partners] of Object.entries(synergyStats)) {
  for (const [partner, stats] of Object.entries(partners)) {
    if (stats.games >= 10 && champ < partner) { // 중복 방지
      sampleSynergies.push({ champ, partner, ...stats });
    }
  }
}
sampleSynergies.sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate));
for (let i = 0; i < Math.min(10, sampleSynergies.length); i++) {
  const s = sampleSynergies[i];
  console.log(`  ${s.champ} + ${s.partner}: ${s.winRate}% (${s.games} games)`);
}
