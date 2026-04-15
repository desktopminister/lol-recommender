import { useEffect, useMemo, useState } from 'react';
import './RecommendationPanel.css';
import { DraftState } from '../types/draft';
import { RecommendationResult } from '../types/stats';
import { getChampionImageUrl, getChampionName } from '../services/championData';
import { useChampionData } from '../hooks/useChampionData';

interface RecommendationPanelProps {
  draftState: DraftState | null;
  selectedTier: string;
}

const POSITION_LABELS: Record<string, string> = {
  top: 'TOP',
  jungle: 'JUNGLE',
  mid: 'MID',
  bottom: 'ADC',
  utility: 'SUPPORT',
  '': 'UNSCOPED'
};

function getConfidenceIcon(confidence: string) {
  switch (confidence) {
    case 'high':
      return 'High';
    case 'medium':
      return 'Mid';
    case 'low':
      return 'Low';
    default:
      return 'N/A';
  }
}

function getConfidenceText(confidence: string) {
  switch (confidence) {
    case 'high':
      return 'High confidence';
    case 'medium':
      return 'Medium confidence';
    case 'low':
      return 'Low confidence';
    default:
      return 'Confidence unavailable';
  }
}

function getReasonIcon(type: string) {
  switch (type) {
    case 'win_rate':
      return 'WR';
    case 'counter':
      return 'CT';
    case 'synergy':
      return 'SY';
    case 'role_balance':
      return 'RB';
    case 'ban_protection':
      return 'BP';
    case 'archetype_fit':
      return 'AF';
    case 'archetype_combo':
      return 'AC';
    default:
      return '--';
  }
}

export default function RecommendationPanel({ draftState, selectedTier }: RecommendationPanelProps) {
  const [recommendations, setRecommendations] = useState<RecommendationResult[]>([]);
  const [loading, setLoading] = useState(false);
  const championsLoaded = useChampionData();

  const localPosition = useMemo(() => {
    if (!draftState) {
      return '';
    }

    const localPlayer = draftState.myTeam.find((member) => member.cellId === draftState.localPlayerCellId);
    return localPlayer?.assignedPosition || '';
  }, [draftState]);

  useEffect(() => {
    async function fetchRecommendations() {
      if (!draftState?.isActive) {
        setRecommendations([]);
        return;
      }

      setLoading(true);

      try {
        const result = await window.recommendationAPI.getRecommendations(draftState, selectedTier);
        if (result.success && result.recommendations) {
          setRecommendations(result.recommendations);
        } else {
          setRecommendations([]);
        }
      } catch {
        setRecommendations([]);
      } finally {
        setLoading(false);
      }
    }

    fetchRecommendations();
  }, [draftState, selectedTier]);

  if (!championsLoaded) {
    return (
      <div className="recommendation-panel">
        <div className="loading-state">
          <p>Loading champion data...</p>
        </div>
      </div>
    );
  }

  if (!draftState?.isActive) {
    return (
      <div className="recommendation-panel empty">
        <div className="empty-state">
          <span className="empty-icon">Idle</span>
          <p>Start champion select to see recommendations.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="recommendation-panel">
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <p>Analyzing draft...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="recommendation-panel">
      <div className="panel-header">
        <div>
          <h2>Recommended Champions</h2>
          <p className="panel-subtitle">
            {localPosition ? `${POSITION_LABELS[localPosition] || localPosition} pool only` : 'Using all valid positions'}
          </p>
        </div>

        <div className="header-right">
          <span className="tier-badge">{selectedTier.replace('_', ' ').toUpperCase()}</span>
        </div>
      </div>

      <div className="recommendations-list">
        {recommendations.length === 0 ? (
          <div className="empty-recommendations">
            <p>No recommendations are available for the current slot yet.</p>
          </div>
        ) : recommendations.map((recommendation, index) => {
          const championName = getChampionName(recommendation.championId);
          const imageUrl = getChampionImageUrl(recommendation.championId);

          return (
            <div key={recommendation.championId} className={`recommendation-card rank-${index + 1}`}>
              <div className="card-header">
                <div className="rank-badge">{index + 1}</div>

                <div className="champion-info">
                  <div className="champion-icon">
                    <img
                      src={imageUrl}
                      alt={championName}
                      onError={(event) => {
                        (event.target as HTMLImageElement).style.display = 'none';
                        const fallback = (event.target as HTMLImageElement).nextElementSibling as HTMLElement | null;
                        if (fallback) {
                          fallback.style.display = 'flex';
                        }
                      }}
                    />
                    <span className="champion-initial" style={{ display: 'none' }}>
                      {championName.charAt(0)}
                    </span>
                  </div>

                  <div className="champion-details">
                    <h3 className="recommendation-champion-name">{championName}</h3>
                    <div className="champion-meta-row">
                      <div className="confidence-badge">
                        <span className="confidence-icon">{getConfidenceIcon(recommendation.confidence)}</span>
                        <span className="confidence-text">{getConfidenceText(recommendation.confidence)}</span>
                      </div>
                      {recommendation.archetypes?.length ? (
                        <div className="archetype-badges">
                          {recommendation.archetypes.map((archetype) => (
                            <span key={archetype} className="archetype-badge">{archetype}</span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="score-badge">
                  <span className="score-value">{recommendation.score.toFixed(1)}</span>
                  <span className="score-label">Score</span>
                </div>
              </div>

              <div className="card-stats">
                <div className="stat">
                  <span className="stat-label">Win rate</span>
                  <span className="stat-value win-rate">{recommendation.winRate.toFixed(1)}%</span>
                </div>
                <div className="stat">
                  <span className="stat-label">Pick rate</span>
                  <span className="stat-value pick-rate">{recommendation.pickRate.toFixed(1)}%</span>
                </div>
                <div className="stat">
                  <span className="stat-label">Samples</span>
                  <span className="stat-value games-count">{recommendation.gamesSampled.toLocaleString()}</span>
                </div>
              </div>

              <div className="card-reasons">
                <h4>Why this pick</h4>
                <ul className="reasons-list">
                  {recommendation.reasons.map((reason, reasonIndex) => (
                    <li key={reasonIndex} className="reason-item">
                      <span className="reason-icon">{getReasonIcon(reason.type)}</span>
                      <span className="reason-text">{reason.description}</span>
                      <span className="reason-value">+{reason.value.toFixed(1)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
