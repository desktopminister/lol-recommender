import { useCallback, useEffect, useState } from 'react';
import { DraftState, TeamMember } from '../types/draft';

function mapTeamMember(member: TeamMember, isAlly: boolean): TeamMember {
  return {
    cellId: member.cellId,
    championId: member.championId || 0,
    assignedPosition: member.assignedPosition || '',
    isAlly,
    spell1Id: member.spell1Id || 0,
    spell2Id: member.spell2Id || 0,
    summonerId: member.summonerId,
    puuid: member.puuid
  };
}

function normalizeDraftState(data: DraftState): DraftState {
  return {
    isActive: true,
    phase: data.timer?.phase || data.phase || 'PLANNING',
    timer: {
      phase: data.timer?.phase || '',
      adjustedTimeLeftInPhase: data.timer?.adjustedTimeLeftInPhase || 0,
      totalTimeInPhase: data.timer?.totalTimeInPhase || 0
    },
    myTeam: data.myTeam?.map((member) => mapTeamMember(member, true)) || [],
    theirTeam: data.theirTeam?.map((member) => mapTeamMember(member, false)) || [],
    bans: {
      myTeamBans: data.bans?.myTeamBans || [],
      theirTeamBans: data.bans?.theirTeamBans || []
    },
    pickTurn: data.pickTurn || 0,
    localPlayerCellId: data.localPlayerCellId || 0
  };
}

export function useLCU() {
  const [isConnected, setIsConnected] = useState(false);
  const [isInChampSelect, setIsInChampSelect] = useState(false);
  const [draftState, setDraftState] = useState<DraftState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      const status = await window.lcuAPI.getStatus();
      setIsConnected(status.connected);
    } catch (statusError) {
      console.error('Failed to check LCU status:', statusError);
    }
  }, []);

  const reconnect = useCallback(async () => {
    setError(null);

    try {
      const result = await window.lcuAPI.reconnect();
      if (!result.success) {
        setError(result.error || 'Failed to reconnect to LCU.');
      }
    } catch {
      setError('An unexpected error occurred while reconnecting to LCU.');
    }
  }, []);

  useEffect(() => {
    checkStatus();

    const unsubscribe = window.lcuAPI.onStatusChange((_event, data) => {
      console.log('[LCU] Status changed:', data);

      if (data.status === 'connected') {
        setIsConnected(true);
        setError(null);
        return;
      }

      if (data.status === 'disconnected') {
        setIsConnected(false);
        setIsInChampSelect(false);
        setDraftState(null);
        return;
      }

      setIsConnected(false);
      setError(data.error || 'LCU connection error');
    });

    return unsubscribe;
  }, [checkStatus]);

  useEffect(() => {
    const unsubscribeStart = window.lcuAPI.onChampSelectStarted((_event, data) => {
      console.log('[LCU] Champ select started:', data);
      setIsInChampSelect(true);
      setDraftState(normalizeDraftState(data));
    });

    const unsubscribeEnd = window.lcuAPI.onChampSelectEnded(() => {
      console.log('[LCU] Champ select ended');
      setIsInChampSelect(false);
      setDraftState(null);
    });

    const unsubscribePick = window.lcuAPI.onPickUpdated((_event, data) => {
      console.log('[LCU] Pick updated:', data);

      setDraftState((previousState) => {
        if (!previousState) {
          return null;
        }

        const teamKey = data.isAlly ? 'myTeam' : 'theirTeam';
        const updatedTeam = previousState[teamKey].map((member) => {
          if (member.cellId !== data.actorCellId) {
            return member;
          }

          return {
            ...member,
            championId: data.championId,
            assignedPosition: data.position || member.assignedPosition
          };
        });

        return {
          ...previousState,
          [teamKey]: updatedTeam
        };
      });
    });

    const unsubscribeBan = window.lcuAPI.onBanUpdated((_event, data) => {
      console.log('[LCU] Ban updated:', data);

      setDraftState((previousState) => {
        if (!previousState) {
          return null;
        }

        const banKey = data.isAlly ? 'myTeamBans' : 'theirTeamBans';
        const currentBans = previousState.bans[banKey];

        if (currentBans.includes(data.championId)) {
          return previousState;
        }

        return {
          ...previousState,
          bans: {
            ...previousState.bans,
            [banKey]: [...currentBans, data.championId]
          }
        };
      });
    });

    const unsubscribePhase = window.lcuAPI.onPhaseChanged((_event, data) => {
      console.log('[LCU] Phase changed:', data);

      setDraftState((previousState) => {
        if (!previousState) {
          return null;
        }

        return {
          ...previousState,
          phase: data.newPhase,
          timer: {
            ...previousState.timer,
            phase: data.newPhase,
            adjustedTimeLeftInPhase: data.timeLeft
          }
        };
      });
    });

    return () => {
      unsubscribeStart();
      unsubscribeEnd();
      unsubscribePick();
      unsubscribeBan();
      unsubscribePhase();
    };
  }, []);

  return {
    isConnected,
    isInChampSelect,
    draftState,
    error,
    reconnect
  };
}
