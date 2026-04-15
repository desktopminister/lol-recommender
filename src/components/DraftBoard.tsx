import { useMemo } from 'react';
import './DraftBoard.css';
import { DraftState, TeamMember } from '../types/draft';
import { getChampionImageUrl, getChampionName } from '../services/championData';
import { useChampionData } from '../hooks/useChampionData';

interface DraftBoardProps {
  draftState: DraftState | null;
}

const POSITION_NAMES: Record<string, string> = {
  top: 'TOP',
  jungle: 'JGL',
  mid: 'MID',
  bottom: 'BOT',
  utility: 'SUP',
  '': 'TBD'
};

const POSITION_ORDER = ['top', 'jungle', 'mid', 'bottom', 'utility'];

const PHASE_LABELS: Record<string, string> = {
  PLANNING: 'Planning',
  BAN_PICK: 'Ban / Pick',
  FINALIZATION: 'Finalization',
  GAME_START: 'Game Start'
};

export default function DraftBoard({ draftState }: DraftBoardProps) {
  const championsLoaded = useChampionData();

  const sortedMyTeam = useMemo(() => {
    if (!draftState?.myTeam) {
      return [];
    }

    return [...draftState.myTeam].sort((left, right) => {
      const leftIndex = POSITION_ORDER.indexOf(left.assignedPosition);
      const rightIndex = POSITION_ORDER.indexOf(right.assignedPosition);
      return leftIndex - rightIndex;
    });
  }, [draftState?.myTeam]);

  const sortedTheirTeam = useMemo(() => {
    if (!draftState?.theirTeam) {
      return [];
    }

    return [...draftState.theirTeam].sort((left, right) => {
      const leftIndex = POSITION_ORDER.indexOf(left.assignedPosition);
      const rightIndex = POSITION_ORDER.indexOf(right.assignedPosition);
      return leftIndex - rightIndex;
    });
  }, [draftState?.theirTeam]);

  const renderTeamMember = (member: TeamMember, isAlly: boolean) => {
    const isPicked = member.championId !== 0;
    const position = member.assignedPosition || '';
    const championName = isPicked ? getChampionName(member.championId) : 'Unselected';
    const imageUrl = isPicked ? getChampionImageUrl(member.championId) : '';

    return (
      <div
        key={member.cellId}
        className={`team-member ${isAlly ? 'ally' : 'enemy'} ${isPicked ? 'picked' : ''}`}
      >
        <div className="member-position">{POSITION_NAMES[position] || 'TBD'}</div>

        <div className="member-champion">
          {isPicked ? (
            <div className="champion-container">
              <img
                src={imageUrl}
                alt={championName}
                className="champion-image"
                onError={(event) => {
                  (event.target as HTMLImageElement).style.display = 'none';
                }}
              />
              <span className="draft-champion-name">{championName}</span>
            </div>
          ) : (
            <div className="champion-placeholder">
              <span>?</span>
            </div>
          )}
        </div>

        {isPicked && (
          <div className="member-spells">
            {member.spell1Id ? <div className="spell-icon" title="Spell 1">S1</div> : null}
            {member.spell2Id ? <div className="spell-icon" title="Spell 2">S2</div> : null}
          </div>
        )}
      </div>
    );
  };

  const renderBanIcon = (championId: number, index: number) => {
    const championName = getChampionName(championId);
    const imageUrl = getChampionImageUrl(championId);

    return (
      <div key={index} className="ban-item">
        <div className="ban-image-container">
          <img
            src={imageUrl}
            alt={championName}
            className="ban-image"
            onError={(event) => {
              (event.target as HTMLImageElement).style.display = 'none';
              const textSpan = (event.target as HTMLImageElement).nextElementSibling as HTMLElement | null;
              if (textSpan) {
                textSpan.style.display = 'flex';
              }
            }}
          />
          <span className="ban-text" style={{ display: 'none' }}>{championId}</span>
        </div>
        <span className="ban-name">{championName}</span>
      </div>
    );
  };

  if (!championsLoaded) {
    return (
      <div className="draft-board loading">
        <p>Loading champion data...</p>
      </div>
    );
  }

  if (!draftState) {
    return (
      <div className="draft-board empty">
        <p>Waiting for champion select data...</p>
      </div>
    );
  }

  return (
    <div className="draft-board">
      <div className="draft-header">
        <div className="phase-info">
          <span className="phase-label">Current phase:</span>
          <span className="phase-value">{PHASE_LABELS[draftState.phase] || draftState.phase}</span>
        </div>

        {draftState.timer.adjustedTimeLeftInPhase > 0 && (
          <div className="timer">
            <span className="timer-label">Time left:</span>
            <span className="timer-value">
              {Math.ceil(draftState.timer.adjustedTimeLeftInPhase / 1000)}s
            </span>
          </div>
        )}
      </div>

      <div className="draft-content">
        <div className="team-section">
          <h3 className="team-title ally">Allies</h3>
          <div className="team-grid">
            {sortedMyTeam.map((member) => renderTeamMember(member, true))}
          </div>
        </div>

        <div className="bans-section">
          <div className="bans-row">
            <div className="bans-group">
              <span className="bans-label">Ally bans</span>
              <div className="bans-list">
                {draftState.bans.myTeamBans.length === 0
                  ? <span className="no-bans">-</span>
                  : draftState.bans.myTeamBans.map((championId, index) => renderBanIcon(championId, index))}
              </div>
            </div>

            <div className="bans-group">
              <span className="bans-label">Enemy bans</span>
              <div className="bans-list">
                {draftState.bans.theirTeamBans.length === 0
                  ? <span className="no-bans">-</span>
                  : draftState.bans.theirTeamBans.map((championId, index) => renderBanIcon(championId, index))}
              </div>
            </div>
          </div>
        </div>

        <div className="team-section">
          <h3 className="team-title enemy">Enemies</h3>
          <div className="team-grid">
            {sortedTheirTeam.map((member) => renderTeamMember(member, false))}
          </div>
        </div>
      </div>
    </div>
  );
}
