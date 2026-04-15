import './Header.css';

interface HeaderProps {
  isConnected: boolean;
  isInChampSelect: boolean;
  onReconnect: () => void;
}

export default function Header({ isConnected, isInChampSelect, onReconnect }: HeaderProps) {
  return (
    <header className="header">
      <div className="header-left">
        <div className="logo">
          <span className="logo-icon">LDR</span>
          <h1>LOL Draft Recommender</h1>
        </div>
      </div>

      <div className="header-right">
        <div className={`status-indicator ${isConnected ? 'connected' : 'disconnected'}`}>
          <span className="status-dot"></span>
          <span className="status-text">{isConnected ? 'LCU Connected' : 'LCU Offline'}</span>
        </div>

        {isInChampSelect ? (
          <div className="champ-select-badge">
            <span className="pulse-dot"></span>
            Champion Select Live
          </div>
        ) : null}

        {!isConnected ? (
          <button className="reconnect-btn-small" onClick={onReconnect}>
            Reconnect
          </button>
        ) : null}
      </div>
    </header>
  );
}
