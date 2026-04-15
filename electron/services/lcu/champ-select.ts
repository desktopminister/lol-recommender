import { EventEmitter } from 'events';
import { LCUConnector } from './connector';

export interface ChampSelectSession {
  gameId: number;
  phase: string;
  localPlayerCellId: number;
  timer: {
    phase: string;
    adjustedTimeLeftInPhase: number;
    totalTimeInPhase: number;
  };
  myTeam: TeamMember[];
  theirTeam: TeamMember[];
  bans: {
    myTeamBans: number[];
    theirTeamBans: number[];
  };
  pickTurn: number;
  actions?: any[]; // LCU actions 배열 (밴/픽 추적용)
}

export interface TeamMember {
  cellId: number;
  championId: number;
  selectedSkinId: number;
  wardSkinId: number;
  spell1Id: number;
  spell2Id: number;
  team: number; // 1: 아군, 2: 적군
  assignedPosition: string; // top, jungle, mid, bottom, utility
  summonerId: string;
  puuid: string;
}

export interface PickUpdate {
  actorCellId: number;
  championId: number;
  isAlly: boolean;
  position?: string;
}

export interface BanUpdate {
  championId: number;
  isAlly: boolean;
  completed?: boolean;
}

// 밴 액션 캐시 (중복 이벤트 방지)
interface BanActionCache {
  [key: string]: number; // actionId -> championId
}

export class ChampSelectHandler extends EventEmitter {
  private lcu: LCUConnector;
  private isMonitoring: boolean = false;
  private currentSession: ChampSelectSession | null = null;
  private eventHandler: ((event: any) => void) | null = null;
  private checkInterval: NodeJS.Timeout | null = null;

  constructor(lcu: LCUConnector) {
    super();
    this.lcu = lcu;
  }

  /**
   * 챔피언 선택 감시 시작
   */
  startMonitoring(): void {
    if (this.isMonitoring) return;

    this.isMonitoring = true;

    // WebSocket 이벤트 핸들러
    this.eventHandler = (event: any) => {
      this.handleLCUEvent(event);
    };

    this.lcu.on('event', this.eventHandler);

    // 폴링으로도 체크 (WebSocket 누락 대비)
    this.checkInterval = setInterval(() => {
      this.checkChampSelectSession();
    }, 1000);

    // 초기 체크
    this.checkChampSelectSession();
  }

  /**
   * 챔피언 선택 감시 중지
   */
  stopMonitoring(): void {
    this.isMonitoring = false;

    if (this.eventHandler) {
      this.lcu.off('event', this.eventHandler);
      this.eventHandler = null;
    }

    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }

    this.currentSession = null;
  }

  /**
   * LCU 이벤트 처리
   */
  private handleLCUEvent(event: any): void {
    const { event: eventName, data } = event;

    // 챔피언 선택 세션 관련 이벤트
    if (eventName === 'OnJsonApiEvent_lol-champ-select_v1_session') {
      this.handleChampSelectEvent(data);
    }

    // 게임 플로우 이벤트 (세션 시작/종료 감지)
    if (eventName === 'OnJsonApiEvent_lol-gameflow_v1_gameflow-phase') {
      this.handleGameflowEvent(data);
    }
  }

  /**
   * 챔피언 선택 세션 확인 (폴링)
   */
  private async checkChampSelectSession(): Promise<void> {
    if (!this.lcu.isConnected()) return;

    try {
      const session = await this.lcu.get<any>('/lol-champ-select/v1/session');
      
      // 디버깅: 세션 데이터 구조 확인
      if (session && session.bans) {
        console.log('[LCU Debug] Session bans:', JSON.stringify({
          myTeamBans: session.bans.myTeamBans,
          theirTeamBans: session.bans.theirTeamBans,
          bansType: typeof session.bans,
          isBansArray: Array.isArray(session.bans)
        }));
      }

      if (session && !this.currentSession) {
        // 새로운 챔피언 선택 세션 시작
        this.currentSession = this.parseSession(session);
        this.emit('champ-select-started', this.currentSession);
        
        // 초기 밴 로깅
        console.log('[LCU Debug] Initial bans:', this.currentSession.bans);
      } else if (!session && this.currentSession) {
        // 챔피언 선택 세션 종료
        this.currentSession = null;
        this.emit('champ-select-ended');
      } else if (session && this.currentSession) {
        // 세션 업데이트 확인
        const newSession = this.parseSession(session);
        this.detectChanges(this.currentSession, newSession);
        this.currentSession = newSession;
      }
    } catch (error) {
      // 세션이 없는 경우 (정상)
      if (this.currentSession) {
        this.currentSession = null;
        this.emit('champ-select-ended');
      }
    }
  }

  /**
   * 챔피언 선택 이벤트 처리
   */
  private handleChampSelectEvent(data: any): void {
    if (!data) return;

    const { eventType, uri, data: eventData } = data;

    // 픽 변경
    if (uri?.includes('champ-select/v1/session') && eventType === 'Update') {
      const newSession = this.parseSession(eventData);

      if (!this.currentSession) {
        this.currentSession = newSession;
        this.emit('champ-select-started', newSession);
      } else {
        this.detectChanges(this.currentSession, newSession);
        this.currentSession = newSession;
      }
    }

    // 밴 이벤트 감지 (Create, Update, Delete 모두 확인)
    if (uri?.includes('champ-select/v1/session/bans') || uri?.includes('bans')) {
      console.log('[LCU WebSocket] Ban event:', { eventType, uri, data: eventData });
      this.handleBanEvent(eventType, eventData);
    }

    // actions 배열 변경 감지 (밴/픽 액션)
    if (uri?.includes('champ-select/v1/session/actions') && eventType === 'Update') {
      console.log('[LCU WebSocket] Actions update:', eventData);
      this.handleActionsEvent(eventData);
    }
  }

  /**
   * 밴 이벤트 처리
   */
  private handleBanEvent(eventType: string, data: any): void {
    if (!data || !this.currentSession) return;

    // bans 배열이 직접 오는 경우
    if (data.myTeamBans || data.theirTeamBans) {
      const myTeamBans = data.myTeamBans || [];
      const theirTeamBans = data.theirTeamBans || [];

      // 새로운 밴 감지
      myTeamBans.forEach((championId: number) => {
        if (championId !== 0 && !this.currentSession!.bans.myTeamBans.includes(championId)) {
          this.currentSession!.bans.myTeamBans.push(championId);
          this.emit('ban-updated', { championId, isAlly: true });
          console.log(`[Ban] Detected from WebSocket (ally): championId=${championId}`);
        }
      });

      theirTeamBans.forEach((championId: number) => {
        if (championId !== 0 && !this.currentSession!.bans.theirTeamBans.includes(championId)) {
          this.currentSession!.bans.theirTeamBans.push(championId);
          this.emit('ban-updated', { championId, isAlly: false });
          console.log(`[Ban] Detected from WebSocket (enemy): championId=${championId}`);
        }
      });
    }

    // bans 객체가 배열로 오는 경우 (대회/교차선택 모드)
    if (Array.isArray(data)) {
      data.forEach((ban: any) => {
        if (ban.championId && ban.championId !== 0) {
          const isAlly = ban.team === 1 || ban.isAlly;
          const targetBans = isAlly ? this.currentSession!.bans.myTeamBans : this.currentSession!.bans.theirTeamBans;
          
          if (!targetBans.includes(ban.championId)) {
            targetBans.push(ban.championId);
            this.emit('ban-updated', { championId: ban.championId, isAlly });
            console.log(`[Ban] Detected from WebSocket array (${isAlly ? 'ally' : 'enemy'}): championId=${ban.championId}`);
          }
        }
      });
    }
  }

  /**
   * actions 이벤트 처리
   */
  private handleActionsEvent(actions: any[]): void {
    if (!actions || !Array.isArray(actions) || !this.currentSession) return;

    const flattenedActions = actions.flatMap((action: any) => Array.isArray(action) ? action : [action]);

    flattenedActions.forEach((action: any) => {
      // 완료된 밴 액션
      if (action.type === 'ban' && action.completed && action.championId && action.championId !== 0) {
        const isAlly = this.isActorOnMyTeam(action.actorCellId, this.currentSession!.myTeam);
        const targetBans = isAlly ? this.currentSession!.bans.myTeamBans : this.currentSession!.bans.theirTeamBans;
        
        if (!targetBans.includes(action.championId)) {
          targetBans.push(action.championId);
          this.emit('ban-updated', { championId: action.championId, isAlly });
          console.log(`[Ban] Detected from actions (${isAlly ? 'ally' : 'enemy'}): championId=${action.championId}`);
        }
      }
    });
  }

  /**
   * 게임 플로우 이벤트 처리
   */
  private handleGameflowEvent(data: any): void {
    if (!data) return;

    const { data: phase } = data;
    
    // ChampionSelect 단계 진입
    if (phase === 'ChampSelect' && !this.currentSession) {
      this.checkChampSelectSession();
    }
  }

  /**
   * 세션 파싱 (모든 게임 모드 지원)
   */
  private parseSession(rawData: any): ChampSelectSession {
    // 밴 데이터 표준화
    const bans = this.parseBans(rawData);

    return {
      gameId: rawData.gameId,
      phase: rawData.timer?.phase || 'UNKNOWN',
      localPlayerCellId: rawData.localPlayerCellId,
      timer: {
        phase: rawData.timer?.phase || '',
        adjustedTimeLeftInPhase: rawData.timer?.adjustedTimeLeftInPhase || 0,
        totalTimeInPhase: rawData.timer?.totalTimeInPhase || 0
      },
      myTeam: rawData.myTeam?.map((member: any) => ({
        cellId: member.cellId,
        championId: member.championId || 0,
        selectedSkinId: member.selectedSkinId || 0,
        wardSkinId: member.wardSkinId || 0,
        spell1Id: member.spell1Id || 0,
        spell2Id: member.spell2Id || 0,
        team: member.team || 1,
        assignedPosition: member.assignedPosition || '',
        summonerId: member.summonerId || '',
        puuid: member.puuid || ''
      })) || [],
      theirTeam: rawData.theirTeam?.map((member: any) => ({
        cellId: member.cellId,
        championId: member.championId || 0,
        selectedSkinId: member.selectedSkinId || 0,
        wardSkinId: member.wardSkinId || 0,
        spell1Id: member.spell1Id || 0,
        spell2Id: member.spell2Id || 0,
        team: member.team || 2,
        assignedPosition: member.assignedPosition || '',
        summonerId: member.summonerId || '',
        puuid: member.puuid || ''
      })) || [],
      bans,
      pickTurn: rawData.pickTurn || 0,
      actions: rawData.actions || [] // actions 배열 저장
    };
  }

  /**
   * 밴 데이터 파싱 (actions 2차원 배열에서 추출)
   * 
   * actions 구조: [[actionGroup1], [actionGroup2], ...]
   * 각 action: { type: 'ban', championId: number, completed: boolean, actorCellId: number }
   * 
   * 팀 구분: actorCellId 0~4 = 내 팀, 5~9 = 상대 팀
   */
  private parseBans(rawData: any): { myTeamBans: number[]; theirTeamBans: number[] } {
    const myTeamBans: number[] = [];
    const theirTeamBans: number[] = [];

    // actions 2차원 배열에서 밴 추출
    if (rawData.actions && Array.isArray(rawData.actions)) {
      for (const actionGroup of rawData.actions) {
        if (!Array.isArray(actionGroup)) continue;
        
        for (const action of actionGroup) {
          // 완료된 밴 액션만 처리
          if (action.type === 'ban' && action.completed && action.championId && action.championId !== 0) {
            // actorCellId로 팀 구분: 0~4는 내 팀, 5~9는 상대 팀
            const isAlly = action.actorCellId >= 0 && action.actorCellId <= 4;
            
            if (isAlly && !myTeamBans.includes(action.championId)) {
              myTeamBans.push(action.championId);
            } else if (!isAlly && !theirTeamBans.includes(action.championId)) {
              theirTeamBans.push(action.championId);
            }
          }
        }
      }
    }

    // 중복 제거 및 정렬
    return {
      myTeamBans: [...new Set(myTeamBans)].sort(),
      theirTeamBans: [...new Set(theirTeamBans)].sort()
    };
  }

  /**
   * actor가 아군 팀인지 확인
   */
  private isActorOnMyTeam(actorCellId: number, myTeam: any[]): boolean {
    if (!myTeam || !Array.isArray(myTeam)) return false;
    return myTeam.some((member: any) => member.cellId === actorCellId);
  }

  /**
   * 변경사항 감지
   */
  private detectChanges(oldSession: ChampSelectSession, newSession: ChampSelectSession): void {
    // 페이즈 변경
    if (oldSession.timer.phase !== newSession.timer.phase) {
      this.emit('phase-changed', {
        oldPhase: oldSession.timer.phase,
        newPhase: newSession.timer.phase,
        timeLeft: newSession.timer.adjustedTimeLeftInPhase
      });
    }

    // 아군 픽 변경
    oldSession.myTeam.forEach((oldMember, index) => {
      const newMember = newSession.myTeam[index];
      if (newMember && oldMember.championId !== newMember.championId && newMember.championId !== 0) {
        this.emit('pick-updated', {
          actorCellId: newMember.cellId,
          championId: newMember.championId,
          isAlly: true,
          position: newMember.assignedPosition
        });
      }
    });

    // 적군 픽 변경
    oldSession.theirTeam.forEach((oldMember, index) => {
      const newMember = newSession.theirTeam[index];
      if (newMember && oldMember.championId !== newMember.championId && newMember.championId !== 0) {
        this.emit('pick-updated', {
          actorCellId: newMember.cellId,
          championId: newMember.championId,
          isAlly: false,
          position: newMember.assignedPosition
        });
      }
    });

    // 밴 변경 감지 (bans 객체에서)
    this.detectBanChanges(oldSession, newSession);
  }

  /**
   * 밴 변경 감지 (bans 객체에서)
   */
  private detectBanChanges(oldSession: ChampSelectSession, newSession: ChampSelectSession): void {
    // 아군 밴 변경
    const oldMyBans = new Set(oldSession.bans.myTeamBans);
    const newMyBans = new Set(newSession.bans.myTeamBans);
    
    newMyBans.forEach(championId => {
      if (!oldMyBans.has(championId) && championId !== 0) {
        this.emit('ban-updated', { championId, isAlly: true });
        console.log(`[Ban] Ally ban detected: championId=${championId}`);
      }
    });

    // 적군 밴 변경
    const oldTheirBans = new Set(oldSession.bans.theirTeamBans);
    const newTheirBans = new Set(newSession.bans.theirTeamBans);
    
    newTheirBans.forEach(championId => {
      if (!oldTheirBans.has(championId) && championId !== 0) {
        this.emit('ban-updated', { championId, isAlly: false });
        console.log(`[Ban] Enemy ban detected: championId=${championId}`);
      }
    });
  }

  /**
   * 현재 세션 반환
   */
  getCurrentSession(): ChampSelectSession | null {
    return this.currentSession;
  }

  /**
   * 챔피언 선택 (LCU API 호출)
   */
  async selectChampion(championId: number): Promise<void> {
    if (!this.currentSession) {
      throw new Error('챔피언 선택 세션이 활성화되지 않았습니다.');
    }

    const actionId = this.findActionId(this.currentSession.localPlayerCellId);
    if (!actionId) {
      throw new Error('현재 픽 차례가 아닙니다.');
    }

    await this.lcu.post(`/lol-champ-select/v1/session/actions/${actionId}`, {
      championId,
      completed: true
    });
  }

  /**
   * 챔피언 밴 (LCU API 호출)
   */
  async banChampion(championId: number): Promise<void> {
    if (!this.currentSession) {
      throw new Error('챔피언 선택 세션이 활성화되지 않았습니다.');
    }

    const actionId = this.findBanActionId(this.currentSession.localPlayerCellId);
    if (!actionId) {
      throw new Error('현재 밴 차례가 아닙니다.');
    }

    await this.lcu.post(`/lol-champ-select/v1/session/actions/${actionId}`, {
      championId,
      completed: true
    });
  }

  /**
   * 현재 사용자의 action ID 찾기
   */
  private findActionId(cellId: number): number | null {
    return this.findPendingActionId(cellId, 'pick');
  }

  /**
   * 현재 사용자의 밴 action ID 찾기
   */
  private findBanActionId(cellId: number): number | null {
    return this.findPendingActionId(cellId, 'ban');
  }

  private findPendingActionId(cellId: number, actionType: 'pick' | 'ban'): number | null {
    if (!this.currentSession?.actions || !Array.isArray(this.currentSession.actions)) {
      return null;
    }

    const flattenedActions = this.currentSession.actions.flatMap((actionGroup: any) =>
      Array.isArray(actionGroup) ? actionGroup : [actionGroup]
    );

    const action = flattenedActions.find((candidate: any) => {
      if (!candidate || typeof candidate !== 'object') {
        return false;
      }

      return (
        candidate.actorCellId === cellId &&
        candidate.type === actionType &&
        candidate.completed === false
      );
    });

    return typeof action?.id === 'number' ? action.id : null;
  }
}
