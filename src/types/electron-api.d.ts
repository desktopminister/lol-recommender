import type { DraftState } from './draft';
import type { RecommendationResult } from './stats';

interface LCUStatus {
  connected: boolean;
}

interface LCUReconnectResult {
  success: boolean;
  error?: string;
}

interface LCUStatusEvent {
  status: 'connected' | 'disconnected' | 'error';
  port?: number;
  error?: string;
}

interface PickUpdatedEvent {
  actorCellId: number;
  championId: number;
  isAlly: boolean;
  position?: string;
}

interface BanUpdatedEvent {
  championId: number;
  isAlly: boolean;
}

interface PhaseChangedEvent {
  oldPhase: string;
  newPhase: string;
  timeLeft: number;
}

interface RecommendationResponse {
  success: boolean;
  recommendations?: RecommendationResult[];
  error?: string;
}

interface CurrentPatchResponse {
  success: boolean;
  patch?: string;
  error?: string;
}

declare global {
  interface Window {
    lcuAPI: {
      getStatus: () => Promise<LCUStatus>;
      reconnect: () => Promise<LCUReconnectResult>;
      onStatusChange: (callback: (_event: unknown, data: LCUStatusEvent) => void) => () => void;
      onChampSelectStarted: (callback: (_event: unknown, data: DraftState) => void) => () => void;
      onChampSelectEnded: (callback: () => void) => () => void;
      onPickUpdated: (callback: (_event: unknown, data: PickUpdatedEvent) => void) => () => void;
      onBanUpdated: (callback: (_event: unknown, data: BanUpdatedEvent) => void) => () => void;
      onPhaseChanged: (callback: (_event: unknown, data: PhaseChangedEvent) => void) => () => void;
    };
    recommendationAPI: {
      getRecommendations: (draftState: DraftState, selectedTier: string) => Promise<RecommendationResponse>;
      getCurrentPatch: () => Promise<CurrentPatchResponse>;
    };
  }
}

export {};
