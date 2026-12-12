import { useState } from "react";

import { ContactModal } from "@/components/ContactModal";
import { FOOTER } from "@/data/site";

export function Footer() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <footer id="contact" className="footer">
        <div className="footer__main">
          <h2>
            {FOOTER.titleLines.map((line) => (
              <span key={line} className="footer__line">
                {line}
              </span>
            ))}
          </h2>

          <button
            className="button"
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
          >
            CONTACT THE TEAM <strong aria-hidden="true">↗</strong>
          </button>
        </div>

        <div className="footer__partners" aria-label="IEEE partners">
          <img
            className="footer__partner footer__partner--ieee"
            src="/IEEE.png"
            alt="IEEE"
            loading="lazy"
            decoding="async"
          />
          <img
            className="footer__partner footer__partner--mec"
            src="/IEEE%20MEC.png"
            alt="IEEE MEC Student Branch"
            loading="lazy"
            decoding="async"
          />
          <img
            className="footer__partner footer__partner--ras"
            src="/RAS.png"
            alt="IEEE Robotics and Automation Society (RAS)"
            loading="lazy"
            decoding="async"
          />
        </div>

        <p className="footer__note">{FOOTER.note}</p>
      </footer>

      <ContactModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
