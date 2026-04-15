import { useEffect, useState } from 'react';
import './App.css';
import Header from './components/Header';
import DraftBoard from './components/DraftBoard';
import RecommendationPanel from './components/RecommendationPanel';
import TierSelector from './components/TierSelector';
import StatusBar from './components/StatusBar';
import { useLCU } from './hooks/useLCU';
import packageJson from '../package.json';

function App() {
  const {
    isConnected,
    isInChampSelect,
    draftState,
    error,
    reconnect
  } = useLCU();

  const [selectedTier, setSelectedTier] = useState('emerald_plus');
  const [currentPatch, setCurrentPatch] = useState('16.7.1');

  useEffect(() => {
    console.log('[App] LCU Status:', { isConnected, isInChampSelect, error });
  }, [isConnected, isInChampSelect, error]);

  useEffect(() => {
    let isMounted = true;

    async function loadCurrentPatch() {
      try {
        const result = await window.recommendationAPI.getCurrentPatch();
        if (isMounted && result.success && result.patch) {
          setCurrentPatch(result.patch);
        }
      } catch (patchError) {
        console.error('[App] Failed to load current patch:', patchError);
      }
    }

    loadCurrentPatch();

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="app">
      <Header
        isConnected={isConnected}
        isInChampSelect={isInChampSelect}
        onReconnect={reconnect}
      />

      <main className="main-content">
        {!isConnected ? (
          <div className="connect-screen">
            <div className="connect-icon">LCU</div>
            <h2>Waiting for League Client</h2>
            <p>Open the League of Legends client and the app will reconnect automatically.</p>
            {error ? <p className="error-message">{error}</p> : null}
            <button className="reconnect-btn" onClick={reconnect}>
              Reconnect
            </button>
          </div>
        ) : !isInChampSelect ? (
          <div className="waiting-screen">
            <div className="waiting-icon">Draft</div>
            <h2>Waiting for champion select</h2>
            <p>Start or join a game and live draft recommendations will begin automatically.</p>
          </div>
        ) : (
          <div className="draft-screen">
            <div className="top-controls">
              <TierSelector selectedTier={selectedTier} onTierChange={setSelectedTier} />
            </div>

            <div className="draft-layout">
              <div className="draft-board-container">
                <DraftBoard draftState={draftState} />
              </div>

              <div className="recommendation-container">
                <RecommendationPanel draftState={draftState} selectedTier={selectedTier} />
              </div>
            </div>
          </div>
        )}
      </main>

      <StatusBar
        appVersion={packageJson.version}
        isConnected={isConnected}
        isInChampSelect={isInChampSelect}
        currentPatch={currentPatch}
      />
    </div>
  );
}

export default App;
