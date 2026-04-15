// 수집된 데이터로 승률 통계 계산
const fs = require('fs');
const path = require('path');

const dbDir = path.join(__dirname, 'database');

// 현재 패치 확인 및 폴더 찾기
function getCurrentPatchDir() {
  const versions = fs.readdirSync(dbDir);
  // 16.7.1 같은 형식 찾기
  const patchDir = versions.find(v => /^\d+\.\d+\.\d+$/.test(v));
  return patchDir ? path.join(dbDir, patchDir) : null;
}

// 모든 매치 파일 로드
function loadAllMatches(patchDir) {
  const matchesDir = path.join(patchDir, 'matches');
  const matches = [];
  
  if (!fs.existsSync(matchesDir)) {
    console.log('No matches directory found');
    return matches;
  }
  
  const tiers = fs.readdirSync(matchesDir);
  for (const tier of tiers) {
    const tierDir = path.join(matchesDir, tier);
    if (!fs.statSync(tierDir).isDirectory()) continue;
    
    const files = fs.readdirSync(tierDir).filter(f => f.endsWith('.json'));
    console.log(`Loading ${files.length} matches from ${tier}`);
    
    for (const file of files) {
      try {
        const match = JSON.parse(fs.readFileSync(path.join(tierDir, file), 'utf-8'));
        matches.push(match);
      } catch (e) {
        console.log(`Error loading ${file}: ${e.message}`);
      }
    }
  }
  
  return matches;
}

// 메인
const patchDir = getCurrentPatchDir();
if (!patchDir) {
  console.error('No patch directory found in database');
  process.exit(1);
}

console.log(`=== Calculating Statistics for ${path.basename(patchDir)} ===\n`);

const data = loadAllMatches(patchDir);
console.log(`\nTotal matches loaded: ${data.length}\n`);

// 챔피언별 통계
const championStats = {};

for (const match of data) {
  for (const p of match.participants) {
    const champId = p.championId;

    if (!championStats[champId]) {
      championStats[champId] = {
        championId: champId,
        games: 0,
        wins: 0,
        losses: 0,
        kills: 0,
        deaths: 0,
        assists: 0
      };
    }

    championStats[champId].games++;
    if (p.win) {
      championStats[champId].wins++;
    } else {
      championStats[champId].losses++;
    }
    championStats[champId].kills += p.kills || 0;
    championStats[champId].deaths += p.deaths || 0;
    championStats[champId].assists += p.assists || 0;
  }
}

// 승률 계산 및 정렬
const statsArray = Object.values(championStats).map(stat => ({
  ...stat,
  winRate: (stat.wins / stat.games * 100).toFixed(1),
  kda: stat.deaths > 0 ? ((stat.kills + stat.assists) / stat.deaths).toFixed(2) : 'Perfect'
}));

// 승률순 정렬
statsArray.sort((a, b) => parseFloat(b.winRate) - parseFloat(a.winRate));

// 결과 출력
console.log('\n=== Top Champions by Win Rate ===\n');
console.log('Rank | Champion ID | Games | Wins | Losses | Win Rate | KDA');
console.log('-----|-------------|--------|------|--------|----------|------');

for (let i = 0; i < Math.min(20, statsArray.length); i++) {
  const s = statsArray[i];
  console.log(
    `${(i+1).toString().padStart(4)} | ` +
    `${s.championId.toString().padStart(11)} | ` +
    `${s.games.toString().padStart(6)} | ` +
    `${s.wins.toString().padStart(4)} | ` +
    `${s.losses.toString().padStart(6)} | ` +
    `${s.winRate.padStart(7)}% | ` +
    `${s.kda}`
  );
}

// 통계 저장
const statsResult = {
  calculatedAt: new Date().toISOString(),
  patch: path.basename(patchDir),
  totalMatches: data.length,
  uniqueChampions: Object.keys(championStats).length,
  championStats: statsArray
};

fs.writeFileSync(
  path.join(patchDir, 'champion_stats.json'),
  JSON.stringify(statsResult, null, 2)
);

console.log(`\n✓ Statistics saved to ${path.basename(patchDir)}/champion_stats.json`);
console.log(` Total unique champions: ${statsResult.uniqueChampions}`);

// 컬렉션 요약 저장
const collectionSummary = {
  collectedAt: new Date().toISOString(),
  patch: path.basename(patchDir),
  totalMatches: data.length,
  byTier: {}
};

const matchesDir = path.join(patchDir, 'matches');
if (fs.existsSync(matchesDir)) {
  const tiers = fs.readdirSync(matchesDir);
  for (const tier of tiers) {
    const tierDir = path.join(matchesDir, tier);
    if (fs.statSync(tierDir).isDirectory()) {
      const count = fs.readdirSync(tierDir).filter(f => f.endsWith('.json')).length;
      collectionSummary.byTier[tier] = { matches: count };
    }
  }
}

fs.writeFileSync(
  path.join(patchDir, 'collection_summary.json'),
  JSON.stringify(collectionSummary, null, 2)
);

console.log(`✓ Collection summary saved to ${path.basename(patchDir)}/collection_summary.json`);
