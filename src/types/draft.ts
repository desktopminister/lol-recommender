export interface TeamMember {
  cellId: number;
  championId: number;
  assignedPosition: string;
  isAlly: boolean;
  spell1Id?: number;
  spell2Id?: number;
  summonerId?: string;
  puuid?: string;
}

export interface DraftState {
  isActive: boolean;
  phase: string;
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
  localPlayerCellId: number;
}

export interface ChampionData {
  id: number;
  name: string;
  title: string;
  roles: string[];
  image: string;
}

export type GamePhase = 
  | 'Lobby'
  | 'Matchmaking'
  | 'ReadyCheck'
  | 'ChampSelect'
  | 'GameStart'
  | 'InProgress'
  | 'WaitingForStats'
  | 'PreEndOfGame'
  | 'EndOfGame'
  | 'None';

export type SelectPhase = 
  | 'PLANNING'
  | 'BAN_PICK'
  | 'FINALIZATION'
  | 'UNKNOWN';
