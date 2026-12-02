import { markWordmarkLogo, hideImg } from "../../components/dom-handlers";
import { LanguagePicker } from "../../components/LanguagePicker";

export function LandingHeader({ onLogin }: { onLogin: () => void }) {
  return (
    <header className="landing-header">
      <div className="brand-wrapper">
        <img
          src="/favicon.svg"
          alt=""
          className="brand-logo"
          onLoad={markWordmarkLogo}
          onError={hideImg}
        />
        <span className="brand">NusantaraChess</span>
      </div>
      <div className="landing-header-actions">
        <LanguagePicker />
        <button type="button" className="landing-header-cta" id="landingHeaderCta" onClick={onLogin}>Masuk</button>
      </div>
    </header>
  );
}
