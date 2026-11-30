import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useUi } from "../stores/ui";

const WORDMARK = "ORESENTINEL".split("");

function Rock({ className, flip }: { className: string; flip?: boolean }) {
  return (
    <svg
      className={className}
      viewBox="0 0 420 520"
      aria-hidden
      style={flip ? { transform: "scaleX(-1)" } : undefined}
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <linearGradient id={`rock-body-${className}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2a2b28" />
          <stop offset="45%" stopColor="#171917" />
          <stop offset="100%" stopColor="#0b0d0c" />
        </linearGradient>
        <linearGradient id={`rock-rim-${className}`} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="#d28c5b" stopOpacity="0.5" />
          <stop offset="35%" stopColor="#8d5a3c" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#d28c5b" stopOpacity="0" />
        </linearGradient>
      </defs>
      <clipPath id={`rock-clip-${className}`}>
        <path d="M18 520 L8 380 L52 268 L34 206 L104 150 L96 96 L186 54 L258 72 L322 40 L366 118 L404 162 L386 250 L414 322 L380 520 Z" />
      </clipPath>
      <path
        d="M18 520 L8 380 L52 268 L34 206 L104 150 L96 96 L186 54 L258 72 L322 40 L366 118 L404 162 L386 250 L414 322 L380 520 Z"
        fill={`url(#rock-body-${className})`}
      />
      <g clipPath={`url(#rock-clip-${className})`}>
        <image
          href="/assets/industrial/ore-macro.jpg"
          x="-40"
          y="-20"
          width="520"
          height="580"
          preserveAspectRatio="xMidYMid slice"
          opacity="0.62"
          style={{ filter: "saturate(0.55) contrast(1.15) brightness(0.55)" }}
        />
        <path
          d="M18 520 L8 380 L52 268 L34 206 L104 150 L96 96 L186 54 L258 72 L322 40 L366 118 L404 162 L386 250 L414 322 L380 520 Z"
          fill="#050606"
          opacity="0.28"
        />
      </g>
      <path
        d="M18 520 L8 380 L52 268 L34 206 L104 150 L96 96 L186 54 L258 72 L322 40 L366 118 L404 162 L386 250 L414 322 L380 520 Z"
        fill="none"
        stroke={`url(#rock-rim-${className})`}
        strokeWidth="2"
      />
      <path d="M96 96 L140 200 L104 150 Z" fill="#0d0f0e" opacity="0.7" />
      <path d="M258 72 L232 190 L186 54 Z" fill="#33352f" opacity="0.55" />
      <path d="M366 118 L300 214 L404 162 Z" fill="#1b1d1a" opacity="0.8" />
      <path d="M52 268 L160 300 L120 380 L8 380 Z" fill="#232521" opacity="0.75" />
      <path d="M300 214 L386 250 L350 360 L258 320 Z" fill="#141614" opacity="0.85" />
      <path d="M120 380 L258 320 L300 430 L210 520 L60 470 Z" fill="#101211" opacity="0.9" />
      <path
        d="M104 150 L186 54 L258 72 M258 72 L322 40 L366 118 M300 214 L404 162"
        fill="none"
        stroke="#d28c5b"
        strokeOpacity="0.22"
        strokeWidth="1.1"
      />
    </svg>
  );
}

export function Hero() {
  const reduceMotion = useUi((state) => state.reduceMotion);
  const quality = useUi((state) => state.quality);
  const stageRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const rocksRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [introDone, setIntroDone] = useState(reduceMotion || quality === "STATIC");

  useEffect(() => {
    if (reduceMotion || quality === "STATIC") {
      setIntroDone(true);
      return;
    }
    const timer = window.setTimeout(() => setIntroDone(true), 1900);
    return () => window.clearTimeout(timer);
  }, [reduceMotion, quality]);

  useEffect(() => {
    if (reduceMotion) return;
    const hero = stageRef.current?.parentElement;
    if (!hero) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const height = hero.offsetHeight || 1;
      const progress = Math.min(1, Math.max(0, window.scrollY / height));
      if (stageRef.current) {
        stageRef.current.style.transform = `scale(${1 - progress * 0.16}) translateY(${progress * 4}%)`;
      }
      if (bgRef.current) {
        bgRef.current.style.transform = `scale(${1.06 + progress * 0.1}) translateY(${progress * -4}%)`;
      }
      if (wordRef.current) {
        wordRef.current.style.transform = `translate(-50%, calc(-50% - ${progress * 12}%))`;
        wordRef.current.style.opacity = String(1 - progress * 0.85);
      }
      if (rocksRef.current) {
        rocksRef.current.style.transform = `translateY(${progress * 14}%) scale(${1 + progress * 0.08})`;
      }
      if (contentRef.current) {
        contentRef.current.style.opacity = String(Math.max(0, 1 - progress * 2.4));
        contentRef.current.style.transform = `translateY(${progress * 22}px)`;
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [reduceMotion]);

  return (
    <section className="hero" id="top" aria-label="OreSentinel introduction">
      <div
        className="hero-stage"
        ref={stageRef}
        style={
          reduceMotion
            ? undefined
            : {
                animation: "hero-zoom 1.35s cubic-bezier(0.22,0.61,0.36,1) both",
              }
        }
      >
        <div className="hero-bg" ref={bgRef} />
        <div className="hero-haze" />
        <div className="hero-wordmark" ref={wordRef} aria-hidden>
          {WORDMARK.map((letter, index) => (
            <span
              key={`${letter}-${index}`}
              style={{
                animationDelay: `${120 + index * 55}ms`,
                opacity: reduceMotion ? 1 : undefined,
                transform: reduceMotion ? "none" : undefined,
              }}
            >
              {letter}
            </span>
          ))}
        </div>
        <div className="hero-mid" />
        <h1 className="sr-only">OreSentinel — built to see what others miss</h1>
        <div className="hero-rocks" ref={rocksRef}>
          <Rock className="rock-right" />
          <Rock className="rock-left" flip />
        </div>
      </div>

      <div
        className="hero-content"
        ref={contentRef}
        style={{
          opacity: introDone ? 1 : 0,
          transform: introDone ? "none" : "translateY(16px)",
          transition: "opacity 900ms cubic-bezier(0.22,0.61,0.36,1), transform 900ms cubic-bezier(0.22,0.61,0.36,1)",
        }}
      >
        <div>
          <p className="chapter-kicker">Tata Steel · Women of Mettle 2026</p>
          <h2 className="hero-title">Built to see what others miss.</h2>
          <p className="hero-support">
            Spot oversized material. Assess the risk. Understand what causes downtime.
          </p>
          <div className="hero-actions">
            <Link
              to="/login"
              className="inline-flex h-10 items-center gap-2 border border-copper/60 bg-copper/12 px-4 text-[12px] font-medium text-[#f3e9da] transition-colors hover:bg-copper/20"
            >
              Open workspace <ArrowUpRight size={13} />
            </Link>
            <a
              href="#perception"
              className="inline-flex h-10 items-center gap-2 border border-white/15 px-4 text-[12px] text-white/70 transition-colors hover:border-white/35 hover:text-white"
            >
              Explore <ArrowDownRight size={13} />
            </a>
          </div>
          <p className="mt-3 max-w-[46ch] text-[9.5px] leading-relaxed text-white/35">
            Research prototype. Human-reviewed decision support only; not a certified industrial safety system and not
            connected to plant machinery.
          </p>
        </div>
        <div className="hero-meta">
          <div className="hero-meta-row">
            <span>Five domains</span>
            <span>One record</span>
          </div>
          <div className="hero-meta-row">
            <span>Baseline detector</span>
            <span>Classical CV</span>
          </div>
          <div className="hero-meta-row">
            <span>Evidence</span>
            <span>Demo + measured</span>
          </div>
        </div>
      </div>

      <div className="hero-scroll" aria-hidden>
        <span>Scroll</span>
        <i />
      </div>
    </section>
  );
}

export function HeroZoomKeyframes() {
  return (
    <style>{`
      @keyframes hero-zoom {
        from { transform: scale(1.24); }
        to { transform: scale(1); }
      }
    `}</style>
  );
}
