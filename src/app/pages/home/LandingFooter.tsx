import { useState } from "react";
import { Link } from "../../components/Link";
import { FaqDialog } from "./FaqDialog";
import { PrivacyDialog } from "./PrivacyDialog";
import { TermsDialog } from "./TermsDialog";

type Legal = "legal-privacy" | "legal-terms" | "legal-faq";

export function LandingFooter() {
  const [legal, setLegal] = useState<Legal | null>(null);
  const close = () => setLegal(null);
  return (
    <footer className="landing-footer" id="landing-footer">
      <div className="footer-grid">
        <div className="footer-col footer-about">
          <h2 className="footer-heading">Tentang</h2>
          <p>
            Platform catur berbahasa Indonesia: main dengan rating Elo, latihan melawan karakter bot, puzzle personal, dan bedah partai dengan analisis Stockfish.
          </p>
        </div>
        <nav className="footer-col" aria-label="Navigasi footer">
          <h2 className="footer-heading">Navigasi</h2>
          <ul className="footer-links">
            <li>
              <a
                href="#fitur"
                id="footerFeatureLink"
                onClick={(e) => {
                  e.preventDefault();
                  const target = document.getElementById("fitur");
                  if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                Fitur
              </a>
            </li>
            <li><Link href="/play">Bermain</Link></li>
            <li><Link href="/bot">Lawan Bot</Link></li>
            <li><Link href="/puzzles">Puzzle</Link></li>
            <li><Link href="/leaderboard">Leaderboard</Link></li>
            <li>
              <a href="https://nusantarachess.vercel.app" id="footerCommunityLink" target="_blank" rel="noopener noreferrer">Community</a>
            </li>
          </ul>
        </nav>
        <div className="footer-col">
          <h2 className="footer-heading">Kontak</h2>
          <ul className="footer-links footer-contact">
            <li>Pengembang: Marcell Wang</li>
            <li>
              <a href="mailto:kontak@nusantara-chess.vercel.app" id="footerEmail">kontak@nusantara-chess.vercel.app</a>
            </li>
            <li>Indonesia</li>
          </ul>
        </div>
      </div>
      <div className="footer-bottom">
        <p className="footer-copy">
          ©{" "}
          <span id="footerYear" suppressHydrationWarning>{new Date().getFullYear()}</span>{" "}
          NusantaraChess. Semua hak dilindungi.
        </p>
        <ul className="footer-legal">
          <li>
            <button type="button" className="footer-link-btn" data-legal="legal-privacy" onClick={() => setLegal("legal-privacy")}>Privacy Policy</button>
          </li>
          <li>
            <button type="button" className="footer-link-btn" data-legal="legal-terms" onClick={() => setLegal("legal-terms")}>Terms & Conditions</button>
          </li>
          <li>
            <button type="button" className="footer-link-btn" data-legal="legal-faq" onClick={() => setLegal("legal-faq")}>FAQ</button>
          </li>
        </ul>
      </div>
      <p className="footer-credit" id="footerTikTok">
        TikTok:{" "}
        <span className="footer-credit-handle" data-no-i18n="">@marcxzchessofcheckers</span>
      </p>
      <PrivacyDialog open={legal === "legal-privacy"} onClose={close} />
      <TermsDialog open={legal === "legal-terms"} onClose={close} />
      <FaqDialog open={legal === "legal-faq"} onClose={close} />
    </footer>
  );
}
