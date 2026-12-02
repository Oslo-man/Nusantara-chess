import { LandingHeader } from "./LandingHeader";
import { HeroSection } from "./HeroSection";
import { FeatureStrip } from "./FeatureStrip";
import { TopPlayersSection } from "./TopPlayersSection";
import type { SsrLeaderboardRow } from "../../ssr/types";
import { LandingFooter } from "./LandingFooter";

export function LandingView({ topPlayers, hidden, onOpenAuth }: { topPlayers?: SsrLeaderboardRow[]; hidden: boolean; onOpenAuth: () => void }) {
  return (
    <div id="landing-view" className={hidden ? "hidden" : undefined}>
      <LandingHeader onLogin={onOpenAuth} />
      <HeroSection onStart={onOpenAuth} />
      <FeatureStrip />
      <TopPlayersSection players={topPlayers} />
      <LandingFooter />
    </div>
  );
}
