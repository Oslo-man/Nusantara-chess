interface MatchmakingPageProps {
  active: boolean;
  onCancel: () => void;
}

export function MatchmakingPage({ active, onCancel }: MatchmakingPageProps) {
  return (
    <div id="matchmaking-page" className={"page" + (active ? " active" : "")}>
      <div className="matchmaking-box">
        <div id="searching-view">
          <div className="spinner" />
          <h2>Mencari lawan...</h2>
          <button className="btn-secondary" id="cancel-matchmaking-btn" onClick={onCancel}>Batalkan Pencarian</button>
        </div>
      </div>
    </div>
  );
}
