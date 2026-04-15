import { contextBridge, ipcRenderer } from 'electron';

// LCU 관련 API
contextBridge.exposeInMainWorld('lcuAPI', {
  // LCU 연결 상태
  getStatus: () => ipcRenderer.invoke('lcu-get-status'),
  reconnect: () => ipcRenderer.invoke('lcu-reconnect'),

  // 이벤트 리스너
  onStatusChange: (callback: (event: any, data: any) => void) => {
    ipcRenderer.on('lcu-status', callback);
    return () => ipcRenderer.removeListener('lcu-status', callback);
  },

  onChampSelectStarted: (callback: (event: any, data: any) => void) => {
    ipcRenderer.on('champ-select-started', callback);
    return () => ipcRenderer.removeListener('champ-select-started', callback);
  },

  onChampSelectEnded: (callback: (event: any) => void) => {
    ipcRenderer.on('champ-select-ended', callback);
    return () => ipcRenderer.removeListener('champ-select-ended', callback);
  },

  onPickUpdated: (callback: (event: any, data: any) => void) => {
    ipcRenderer.on('pick-updated', callback);
    return () => ipcRenderer.removeListener('pick-updated', callback);
  },

  onBanUpdated: (callback: (event: any, data: any) => void) => {
    ipcRenderer.on('ban-updated', callback);
    return () => ipcRenderer.removeListener('ban-updated', callback);
  },

  onPhaseChanged: (callback: (event: any, data: any) => void) => {
    ipcRenderer.on('phase-changed', callback);
    return () => ipcRenderer.removeListener('phase-changed', callback);
  }
});

// 추천 관련 API
contextBridge.exposeInMainWorld('recommendationAPI', {
  // 추천 받기
  getRecommendations: (draftState: any, selectedTier: string) => 
    ipcRenderer.invoke('get-recommendations', { draftState, selectedTier }),

  // 현재 패치 버전
  getCurrentPatch: () => ipcRenderer.invoke('get-current-patch')
});

// 타입 정의용 (TypeScript)
declare global {
  interface Window {
    lcuAPI: {
      getStatus: () => Promise<{ connected: boolean }>;
      reconnect: () => Promise<{ success: boolean; error?: string }>;
      onStatusChange: (callback: (event: any, data: any) => void) => () => void;
      onChampSelectStarted: (callback: (event: any, data: any) => void) => () => void;
      onChampSelectEnded: (callback: (event: any) => void) => () => void;
      onPickUpdated: (callback: (event: any, data: any) => void) => () => void;
      onBanUpdated: (callback: (event: any, data: any) => void) => () => void;
      onPhaseChanged: (callback: (event: any, data: any) => void) => () => void;
    };
    recommendationAPI: {
      getRecommendations: (draftState: any, selectedTier: string) => Promise<{
        success: boolean;
        recommendations?: any[];
        error?: string;
      }>;
      getCurrentPatch: () => Promise<{ success: boolean; patch?: string; error?: string }>;
    };
  }
}
