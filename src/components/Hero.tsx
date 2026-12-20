import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { EventCountdown } from "@/components/EventCountdown";
import { useAuth } from "@/context/auth";
import { EVENT_OVERVIEW, HERO, HERO_IMAGE } from "@/data/site";

const TransformerStage = lazy(() => import("@/components/hero/TransformerStage"));

function canUseWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

const HERO_FORM_LABELS = [
  { until: 0.12, label: "BIPEDAL MODE" },
  { until: 0.62, label: "TRANSFORMING" },
  { until: 1.01, label: "VEHICLE MODE" },
] as const;

const STORY_START = 0.12;

function getStoryWindowStart(progress: number) {
  if (progress < STORY_START) return -1;

  const storyProgress = (progress - STORY_START) / (1 - STORY_START);
  const storyWindowCount = EVENT_OVERVIEW.length - 1;
  return Math.min(
    storyWindowCount - 1,
    Math.floor(storyProgress * storyWindowCount),
  );
}

export function Hero() {
  const { openAmbassador } = useAuth();
  const sectionRef = useRef<HTMLElement>(null);
  const progressRef = useRef(0);
  const storyWindowStartRef = useRef(-1);
  const percentRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const formRef = useRef<HTMLSpanElement>(null);

  const [webgl, setWebgl] = useState(false);
  const [ready, setReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [storyWindowStart, setStoryWindowStart] = useState(-1);

  useEffect(() => {
    setWebgl(canUseWebGL());
    setReducedMotion(
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const syncStory = (value: number) => {
      const next = getStoryWindowStart(value);
      if (storyWindowStartRef.current === next) return;

      storyWindowStartRef.current = next;
      setStoryWindowStart(next);
    };

    const params = new URLSearchParams(window.location.search);
    const debugValue = params.get("p");
    if (debugValue !== null) {
      const debug = Number(debugValue);
      if (Number.isFinite(debug)) {
        const value = Math.min(1, Math.max(0, debug));
        progressRef.current = value;
        syncStory(value);
        section.style.setProperty("--p", value.toFixed(4));
        if (percentRef.current) {
          percentRef.current.textContent = `${Math.round(value * 100)
            .toString()
            .padStart(3, "0")}%`;
        }
        if (barRef.current) {
          barRef.current.style.transform = `scaleX(${value})`;
        }
        if (formRef.current) {
          const next = HERO_FORM_LABELS.find((item) => value < item.until);
          formRef.current.textContent = next?.label ?? "VEHICLE MODE";
        }
        return;
      }
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      section.style.setProperty("--p", "0");
      progressRef.current = 0;
      syncStory(0);
      return;
    }

    let target = 0;
    let current = 0;
    let frame = 0;
    let running = false;

    const tick = () => {
      const distance = target - current;
      current += distance * 0.13;
      if (Math.abs(distance) < 0.0004) current = target;

      progressRef.current = current;
      syncStory(current);
      section.style.setProperty("--p", current.toFixed(4));
      if (percentRef.current) {
        percentRef.current.textContent = `${Math.round(current * 100)
          .toString()
          .padStart(3, "0")}%`;
      }
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${current})`;
      }
      if (formRef.current) {
        const next = HERO_FORM_LABELS.find((item) => current < item.until);
        const label = next?.label ?? "VEHICLE MODE";
        if (formRef.current.textContent !== label) {
          formRef.current.textContent = label;
        }
      }

      if (Math.abs(target - current) > 0.0004) {
        frame = window.requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };

    const measure = () => {
      const rect = section.getBoundingClientRect();
      const scrollable = Math.max(1, section.offsetHeight - window.innerHeight);
      target = Math.min(1, Math.max(0, -rect.top / scrollable));
      if (!running) {
        running = true;
        frame = window.requestAnimationFrame(tick);
      }
    };

    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);

    return () => {
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="home"
      className={[
        "hero-sequence",
        reducedMotion ? "hero-sequence--static" : "",
        webgl ? "hero-sequence--webgl" : "hero-sequence--poster",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="hero-pin">
        <div className="hero-backdrop" aria-hidden="true">
          <span className="hero-halftone" />
          <span className="hero-floor" />
          <span className="hero-glow" />
        </div>

        <div
          className={`hero-copy${storyWindowStart >= 0 ? " hero-copy--story" : ""}`}
        >
          <div
            className="hero-intro"
            aria-hidden={storyWindowStart >= 0}
            inert={storyWindowStart >= 0}
          >
            <p className="eyebrow hero-eyebrow">{HERO.eyebrow}</p>

            <h1 className="hero-title">
              {HERO.title} <span>{HERO.titleAccent}</span>
            </h1>

            <p className="hero-blurb">{HERO.blurb}</p>

            <div className="hero-prize">
              <span className="hero-prize__label">TOTAL PRIZE POOL</span>
              <strong className="hero-prize__amount">{HERO.prizePool}</strong>
            </div>

            <div className="hero-controls">
              <div className="hero-countdown">
                <EventCountdown />
              </div>
              <div className="hero-actions">
                <a className="button button--register hero-join" href="#rules">
                  HEED THE CALL AND JOIN <strong aria-hidden="true">→</strong>
                </a>
                <button
                  className="button button--ambassador hero-ambassador"
                  type="button"
                  onClick={openAmbassador}
                >
                  REGISTER AS AMBASSADOR <strong aria-hidden="true">↗</strong>
                </button>
              </div>
            </div>

            <p className="hero-scroll">
              <span className="hero-scroll__line" aria-hidden="true" />
              SCROLL TO TRANSFORM
            </p>
          </div>

          {storyWindowStart >= 0 ? (
            <h1 className="hero-visually-hidden">
              {HERO.title} {HERO.titleAccent} — Robotics Fest
            </h1>
          ) : null}
          <div
            className={`hero-story-window${storyWindowStart >= 0 ? " is-active" : ""}`}
            aria-hidden={storyWindowStart < 0}
          >
            <div
              className="hero-story-track"
              style={{
                transform: `translateY(-${Math.max(0, storyWindowStart) * 25}%)`,
              }}
            >
              {EVENT_OVERVIEW.map((item, index) => (
                <article
                  className="hero-story"
                  key={item.index}
                  aria-hidden={
                    storyWindowStart < 0 ||
                    index < storyWindowStart ||
                    index > storyWindowStart + 1
                  }
                >
                  <p className="hero-story__index">{item.index}</p>
                  <h2 className="hero-story__title">{item.title}</h2>
                  <p className="hero-story__description">{item.description}</p>
                </article>
              ))}
            </div>
          </div>
        </div>

        <div
          className={`hero-stage${ready ? " is-ready" : ""}`}
          aria-hidden="true"
        >
          <div
            className="hero-poster"
            style={{ backgroundImage: `url("${HERO_IMAGE}")` }}
          />
          {webgl ? (
            <Suspense fallback={null}>
              <TransformerStage
                progressRef={progressRef}
                onReady={() => setReady(true)}
                still={reducedMotion}
              />
            </Suspense>
          ) : null}

          <div className="hero-hud">
            <div className="hero-hud__row">
              <span className="hero-hud__tag">UNIT / B-127</span>
              <span ref={formRef} className="hero-hud__mode">
                BIPEDAL MODE
              </span>
            </div>
            <div className="hero-hud__bar">
              <span ref={barRef} className="hero-hud__fill" />
            </div>
            <div className="hero-hud__row">
              <span>AUTOBOT ARCHIVE</span>
              <span ref={percentRef} className="hero-hud__percent">
                000%
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
