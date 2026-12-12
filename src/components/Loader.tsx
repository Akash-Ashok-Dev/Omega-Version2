import { useEffect, useState } from "react";

const MAZE_DURATION_MS = 3500;
const LOGO_HOLD_MS = 1000;
const FADE_MS = 650;

type LoaderPhase = "solving" | "logo" | "exiting" | "gone";

export function Loader() {
  const [phase, setPhase] = useState<LoaderPhase>("solving");

  useEffect(() => {
    const showLogo = window.setTimeout(
      () => setPhase("logo"),
      MAZE_DURATION_MS,
    );
    const fade = window.setTimeout(
      () => setPhase("exiting"),
      MAZE_DURATION_MS + LOGO_HOLD_MS,
    );
    const done = window.setTimeout(
      () => setPhase("gone"),
      MAZE_DURATION_MS + LOGO_HOLD_MS + FADE_MS,
    );

    return () => {
      window.clearTimeout(showLogo);
      window.clearTimeout(fade);
      window.clearTimeout(done);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      className={`loader loader--${phase}`}
      aria-hidden="true"
    >
      <div className="loader__content">
        <div className="loader__stage">
          <svg
            className="loader__maze"
            viewBox="0 0 220 220"
            role="presentation"
          >
            <path
              className="loader__maze-frame"
              d="M36 36H184V184H36V36"
            />
            <path
              className="loader__maze-path"
              d="M70 36V72 M110 72V104 M150 36V72 M150 82H184 M36 108H48 M70 158V184 M150 158H184 M110 112V148 M36 72H44 M176 108H184 M176 36H184 M36 184H48 M88 112H104 M116 158H124"
            />
            <circle
              className="loader__point loader__point--one"
              cx="36"
              cy="36"
              r="5"
            />
            <circle
              className="loader__point loader__point--two"
              cx="184"
              cy="36"
              r="5"
            />
            <circle
              className="loader__point loader__point--three"
              cx="184"
              cy="184"
              r="5"
            />
            <circle
              className="loader__point loader__point--four"
              cx="36"
              cy="184"
              r="5"
            />
          </svg>
          <div className="loader__robot">
            <span />
            <span />
          </div>
        </div>
        <div className="loader__brand">
          <img className="loader__logo" src="/Omega%20Logo.jpeg" alt="" />
          <span>MAZE SOLVED</span>
        </div>
        {phase === "solving" ? (
          <p className="loader__caption">NAVIGATING THE MAZE</p>
        ) : null}
      </div>
    </div>
  );
}

export default Loader;
