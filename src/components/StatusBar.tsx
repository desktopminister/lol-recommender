import './StatusBar.css';

interface StatusBarProps {
  appVersion: string;
  isConnected: boolean;
  isInChampSelect: boolean;
  currentPatch: string;
}

export default function StatusBar({
  appVersion,
  isConnected,
  isInChampSelect,
  currentPatch
}: StatusBarProps) {
  return (
    <footer className="status-bar">
      <div className="status-left">
        <span className="version-info">v{appVersion}</span>
        <span className="separator">|</span>
        <span className="patch-info">Patch {currentPatch}</span>
      </div>

      <div className="status-center">
        {isInChampSelect ? (
          <span className="live-indicator">
            <span className="live-dot"></span>
            Live draft tracking
          </span>
        ) : null}
      </div>

      <div className="status-right">
        <span className={`connection-status ${isConnected ? 'connected' : 'disconnected'}`}>
          {isConnected ? 'LCU Connected' : 'LCU Disconnected'}
        </span>
      </div>
    </footer>
  );
}
