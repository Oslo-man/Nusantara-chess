import { useEffect } from "react";
import { Link } from "../../components/Link";
import { LanguagePicker } from "../../components/LanguagePicker";
import { setTopbarExtra } from "../../site-nav";
import type { NcUser } from "../../lib/runtime";
import { HomeSummaryCard } from "./HomeSummaryCard";
import { HomeWidgetsSection } from "./HomeWidgetsSection";
import { useDashboard } from "./useDashboard";

/** Pemilih bahasa di topbar situs: dititipkan ke SiteNav lewat slot, hanya saat dasbor tampil. */
function useTopbarLanguagePicker(visible: boolean) {
  useEffect(() => {
    if (!visible) return;
    setTopbarExtra(
      <div className="site-topbar-lang">
        <LanguagePicker />
      </div>
    );
    return () => setTopbarExtra(null);
  }, [visible]);
}

interface HomeDashboardProps {
  visible: boolean;
  user: NcUser | null;
  onUserUpdated: (user: NcUser) => void;
}

export function HomeDashboard({ visible, user, onUserUpdated }: HomeDashboardProps) {
  const { summary, lessons } = useDashboard(visible, user);
  useTopbarLanguagePicker(visible);
  return (
    <div className={"container" + (visible ? "" : " hidden")} id="menu-container">
      <div className="home-dashboard">
        <HomeSummaryCard user={user} onUserUpdated={onUserUpdated} />
        <HomeWidgetsSection user={user} summary={summary} lessons={lessons} />
        <Link href="/play" className="home-play-btn">
          <span>Bermain</span>
        </Link>
      </div>
    </div>
  );
}
