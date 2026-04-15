import axios from 'axios';

interface ChampionData {
  id: number;
  key: string;
  name: string;
  title: string;
  image: {
    full: string;
    sprite: string;
    group: string;
  };
  tags: string[];
}

class ChampionDataService {
  private champions: Map<number, ChampionData> = new Map();
  private version: string = '14.4.1';
  private loaded: boolean = false;

  /**
   * Data Dragon에서 챔피언 데이터 로드
   */
  async loadChampionData(): Promise<void> {
    if (this.loaded) return;

    try {
      // 최신 버전 확인
      const versionResponse = await axios.get('https://ddragon.leagueoflegends.com/api/versions.json');
      this.version = versionResponse.data[0];

      // 챔피언 데이터 로드
      const response = await axios.get(
        `https://ddragon.leagueoflegends.com/cdn/${this.version}/data/ko_KR/champion.json`
      );

      const data = response.data.data;
      
      for (const champion of Object.values<any>(data)) {
        const champData: ChampionData = {
          id: parseInt(champion.key),
          key: champion.id,
          name: champion.name,
          title: champion.title,
          image: champion.image,
          tags: champion.tags
        };
        
        this.champions.set(champData.id, champData);
      }

      this.loaded = true;
      console.log(`[ChampionData] Loaded ${this.champions.size} champions`);
    } catch (error) {
      console.error('[ChampionData] Failed to load champion data:', error);
      // 로드 실패 시 기본 데이터 사용
      this.loadFallbackData();
    }
  }

  /**
   * 폴백 데이터 (API 실패 시 사용)
   */
  private loadFallbackData(): void {
    const fallbackData: { [key: number]: string } = {
      266: '아트록스', 103: '아리', 84: '아칼리', 12: '알리스타', 32: '아무무',
      34: '애니비아', 1: '애니', 523: '아펠리오스', 22: '애쉬', 136: '아우렐리온 솔',
      268: '아지르', 432: '바드', 200: '벨베스', 53: '블리츠크랭크', 63: '브랜드',
      201: '브라움', 51: '케이틀린', 164: '카밀', 69: '카시오페아', 31: '초가스',
      42: '코르키', 122: '다리우스', 131: '다이애나', 119: '드레이븐', 36: '문도 박사',
      245: '에코', 60: '엘리스', 28: '이블린', 81: '이즈리얼', 9: '피들스틱스',
      114: '피오라', 105: '피즈', 3: '갈리오', 41: '갱플랭크', 86: '가렌',
      150: '나르', 79: '그라가스', 104: '그레이브스', 120: '헤카림', 74: '하이머딩거',
      420: '일라오이', 39: '이렐리아', 427: '아이번', 40: '잔나', 59: '자르반 4세',
      24: '잭스', 126: '제이스', 202: '진', 222: '징크스', 145: '카이사',
      429: '칼리스타', 43: '카르마', 30: '카서스', 38: '카사딘', 55: '카타리나',
      10: '케일', 141: '케인', 85: '케넨', 121: '카직스', 203: '킨드레드',
      240: '클레드', 96: '코그모', 7: '르블랑', 64: '리 신', 89: '레오나',
      876: '릴리아', 236: '루시안', 117: '룰루', 99: '럭스', 54: '말파이트',
      90: '말자하', 57: '마오카이', 11: '마스터 이', 21: '미스 포츈', 62: '오공',
      82: '모데카이저', 25: '모르가나', 267: '나미', 75: '나서스', 111: '노틸러스',
      518: '니코', 76: '니달리', 56: '녹턴', 20: '누누와 윌럼프', 2: '올라프',
      61: '오리아나', 516: '오른', 80: '판테온', 78: '뽀삐', 555: '파이크',
      133: '퀸', 497: '라칸', 33: '람머스', 421: '렉사이', 526: '사미라',
      360: '세라핀', 147: '세라핀', 113: '세주아니', 235: '세나', 875: '세트',
      35: '샤코', 98: '쉔', 102: '쉬바나', 27: '신지드', 14: '사이온',
      15: '시비르', 72: '스카너', 37: '소나', 16: '소라카', 50: '스웨인',
      134: '신드라', 223: '탐 켄치', 163: '탈리야', 91: '탈론', 44: '타릭',
      17: '티모', 412: '쓰레쉬', 18: '트리스타나', 48: '트런들', 23: '트린다미어',
      4: '트위스티드 페이트', 29: '트위치', 77: '우디르', 6: '우르곳', 110: '바루스',
      67: '베인', 45: '베이가', 161: '벨코즈', 711: '벡스', 254: '바이',
      234: '비에고', 112: '빅토르', 8: '블라디미르', 106: '볼리베어', 19: '워윅',
      498: '자야', 101: '제라스', 5: '신 자오', 157: '야스오', 777: '요네',
      83: '요릭', 350: '유미', 154: '자크', 238: '제드', 221: '제리',
      115: '직스', 26: '질리언', 142: '조이', 143: '자이라', 92: '리븐',
      68: '럼블', 13: '라이즈', 166: '아크샨', 517: '세트'
    };

    for (const [id, name] of Object.entries(fallbackData)) {
      this.champions.set(parseInt(id), {
        id: parseInt(id),
        key: '',
        name,
        title: '',
        image: { full: '', sprite: '', group: '' },
        tags: []
      });
    }

    this.loaded = true;
  }

  /**
   * 챔피언 이름 가져오기
   */
  getChampionName(championId: number): string {
    const champion = this.champions.get(championId);
    return champion?.name || `챔피언 ${championId}`;
  }

  /**
   * 챔피언 아이콘 URL 가져오기
   */
  getChampionImageUrl(championId: number): string {
    const champion = this.champions.get(championId);
    if (!champion || !champion.key) {
      // 폴백 이미지
      return `https://ddragon.leagueoflegends.com/cdn/${this.version}/img/champion/unknown.png`;
    }
    return `https://ddragon.leagueoflegends.com/cdn/${this.version}/img/champion/${champion.key}.png`;
  }

  /**
   * 챔피언 데이터 가져오기
   */
  getChampionData(championId: number): ChampionData | undefined {
    return this.champions.get(championId);
  }

  /**
   * 모든 챔피언 데이터 가져오기
   */
  getAllChampions(): ChampionData[] {
    return Array.from(this.champions.values());
  }

  /**
   * Data Dragon 버전 가져오기
   */
  getVersion(): string {
    return this.version;
  }

  /**
   * 로드 여부 확인
   */
  isLoaded(): boolean {
    return this.loaded;
  }
}

// 싱글톤 인스턴스
export const championDataService = new ChampionDataService();

// 편의 함수
export function getChampionName(championId: number): string {
  return championDataService.getChampionName(championId);
}

export function getChampionImageUrl(championId: number): string {
  return championDataService.getChampionImageUrl(championId);
}
