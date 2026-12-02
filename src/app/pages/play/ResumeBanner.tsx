import type { ServerMatch } from "../../lib/play/play-game";

const CATEGORY_LABELS: Record<string, string> = { bullet: "Bullet", blitz: "Blitz", rapid: "Rapid" };

interface ResumeBannerProps {
  match: ServerMatch | null;
  onResume: () => void;
}

export function ResumeBanner({ match, onResume }: ResumeBannerProps) {
  const category = match ? match.category || "" : "";
  return (
    <div className={"resume-banner" + (match ? "" : " hidden")} id="resume-banner">
      <div className="resume-banner-text">
        <div className="resume-banner-title">Permainan Sedang Berlangsung</div>
        <div className="resume-banner-subtitle" id="resume-banner-subtitle">{match ? "vs " + match.bot.name + " · " + (CATEGORY_LABELS[category] || category) : ""}</div>
      </div>
      <button type="button" className="btn-primary resume-banner-btn" id="resume-game-btn" onClick={onResume}>Lanjutkan Permainan</button>
    </div>
  );
}
