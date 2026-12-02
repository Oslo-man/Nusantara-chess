import { sharePgn } from "./browser-io";
import { useReviewCtx } from "./ReviewContext";

interface BoardMenuProps {
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onCloseSettings: () => void;
}

export function BoardMenu({ settingsOpen, onToggleSettings, onCloseSettings }: BoardMenuProps) {
  const { controller } = useReviewCtx();
  return (
    <div className="bc-boardmenu">
      <div className="bc-bm-icons">
        <button type="button" className="bc-bm-btn" id="settingsBtn" title="Pengaturan" aria-label="Pengaturan" aria-haspopup="true" aria-expanded={settingsOpen} aria-controls="reviewSettingsMenu" onClick={onToggleSettings}>
          <img src="/images/bc-settings.svg" alt="" width={17} height={17} draggable={false} />
        </button>
        <button type="button" className="bc-bm-btn" id="navShare" title="Bagikan PGN" aria-label="Bagikan PGN" aria-disabled={!controller || !controller.hasMoves} onClick={() => controller && sharePgn(controller)}>
          <img src="/images/bc-share.svg" alt="" width={17} height={17} draggable={false} />
        </button>
        <button
          type="button"
          className="bc-bm-btn"
          id="navFlip"
          title="Balik papan"
          aria-label="Balik papan"
          onClick={() => {
            if (controller) controller.flip();
            onCloseSettings();
          }}
        >
          <img src="/images/bc-flip.svg" alt="" width={17} height={17} draggable={false} />
        </button>
      </div>
    </div>
  );
}
