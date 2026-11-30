import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Hero, HeroZoomKeyframes } from "./Hero";
import { Slats } from "./Slats";
import { useUi } from "../stores/ui";
import "./landing.css";

const ParticleField = lazy(() => import("./ParticleField"));

const STATIONS = [
  {
    index: "01",
    name: "Feed",
    note: "Material arrives faster than anyone can measure it by eye.",
  },
  {
    index: "02",
    name: "Perception",
    note: "A frame is validated, hashed and read for regions that could be oversize.",
  },
  {
    index: "03",
    name: "Measurement",
    note: "Pixels become millimetres only when a matching calibration exists.",
  },
  {
    index: "04",
    name: "Risk",
    note: "One policy classifies against equipment thresholds and its own uncertainty.",
  },
  {
    index: "05",
    name: "Response",
    note: "A person reviews, acts, and records what actually happened.",
  },
  {
    index: "06",
    name: "Record",
    note: "The outcome feeds the next comparison, without rewriting the past.",
  },
];

const SHOTS = [
  {
    src: "/assets/shots/dashboard.png",
    title: "Overview",
    note: "Equipment context, evidence and open reviews",
    href: "/dashboard",
    span: true,
  },
  {
    src: "/assets/shots/detection.png",
    title: "Detection",
    note: "Scientific viewer with candidate geometry",
    href: "/detection",
  },
  {
    src: "/assets/shots/risk.png",
    title: "Risk analysis",
    note: "Uncertainty ruler and threshold policy",
    href: "/risk",
  },
  {
    src: "/assets/shots/incidents.png",
    title: "Incidents",
    note: "Lifecycle, evidence graph and outcomes",
    href: "/incidents",
  },
  {
    src: "/assets/shots/analytics.png",
    title: "Analytics",
    note: "Metrics that state their own coverage",
    href: "/analytics",
  },
];

export default function Landing() {
  const reduceMotion = useUi((state) => state.reduceMotion);
  const rootRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<{
    scrollTo: (target: string | number | HTMLElement, options?: Record<string, unknown>) => void;
    destroy: () => void;
  } | null>(null);
  const [solidNav, setSolidNav] = useState(false);

  useEffect(() => {
    if (reduceMotion) return;
    let cancelled = false;
    let frame = 0;
    let instance: {
      raf: (time: number) => void;
      destroy: () => void;
      scrollTo: (target: string | number | HTMLElement, options?: Record<string, unknown>) => void;
    } | null = null;
    import("lenis")
      .then(({ default: Lenis }) => {
        if (cancelled) return;
        instance = new Lenis({ duration: 1.05, smoothWheel: true, wheelMultiplier: 0.9 });
        lenisRef.current = instance;
        const loop = (time: number) => {
          instance?.raf(time);
          frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      instance?.destroy();
      lenisRef.current = null;
    };
  }, [reduceMotion]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll(".reveal"));
    if (reduceMotion) {
      nodes.forEach((node) => node.classList.add("is-in"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "-8% 0px -12% 0px", threshold: 0.1 },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [reduceMotion]);

  useEffect(() => {
    const onScroll = () => setSolidNav(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const jump = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { offset: -10, duration: 1.4 });
    else target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <div className={`landing ${reduceMotion ? "reduce-motion" : ""}`} ref={rootRef} id="top">
      <nav className={`landing-nav ${solidNav ? "is-solid" : ""}`} aria-label="Introduction">
        <a
          href="#top"
          onClick={(event) => {
            event.preventDefault();
            jump("top");
          }}
          className="flex items-center gap-2.5"
        >
          <img src="/assets/brand/emblem.svg" alt="" className="h-7 w-7" />
          <span className="text-[12px] font-semibold tracking-[0.22em]">ORESENTINEL</span>
        </a>
        <div className="nav-links">
          {[
            ["perception", "Perception"],
            ["formation", "Formation"],
            ["material", "Material"],
            ["workspace", "Workspace"],
          ].map(([id, label], index) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={(event) => {
                event.preventDefault();
                jump(id);
              }}
              style={{
                animation: reduceMotion ? undefined : `nav-in 700ms cubic-bezier(0.22,0.61,0.36,1) ${180 + index * 100}ms both`,
              }}
            >
              {label}
            </a>
          ))}
        </div>
        <Link
          to="/login"
          className="ml-auto inline-flex h-8 items-center gap-1.5 border border-white/20 px-3 text-[10px] uppercase tracking-[0.14em] text-white/80 transition-colors hover:border-copper/60 hover:text-white md:ml-6"
        >
          Workspace <ArrowUpRight size={11} />
        </Link>
      </nav>
      <HeroZoomKeyframes />
      <Hero />

      <section className="chapter world" id="perception">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
          <div>
            <p className="chapter-kicker reveal">02 · the chain</p>
            <h2 className="chapter-title reveal" style={{ transitionDelay: "60ms" }}>
              A plant does not fail in one place.
            </h2>
            <p className="chapter-lede reveal" style={{ transitionDelay: "120ms" }}>
              Oversize material is a physical fact. Risk is a judgement about a machine. Downtime is a story told after
              the fact. OreSentinel keeps all three separate, then links them in one traceable record.
            </p>
            <div className="stats-row reveal" style={{ transitionDelay: "180ms" }}>
              {[
                ["05", "Intelligence domains"],
                ["01", "Risk policy service"],
                ["2×", "Measurement states"],
                ["0", "Machine commands"],
              ].map(([value, label]) => (
                <div className="stat" key={label}>
                  <div className="stat-value">{value}</div>
                  <div className="stat-label">{label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="world-map reveal" style={{ transitionDelay: "100ms" }}>
            <span className="world-line" aria-hidden />
            {STATIONS.map((station) => (
              <div className="world-station" key={station.index}>
                <span className="world-index">{station.index}</span>
                <span className="world-name">{station.name}</span>
                <span className="world-note">{station.note}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div id="formation">
        <Suspense
          fallback={
            <div className="particles flex items-center justify-center">
              <p className="mono text-[10px] uppercase tracking-[0.2em] text-white/35">Preparing formation field</p>
            </div>
          }
        >
          <ParticleField />
        </Suspense>
      </div>

      <Slats />

      <section className="editorial">
        <div className="reveal">
          <p className="editorial-kicker">05 · what we refuse to claim</p>
          <h2 className="editorial-title">
            Precision is a promise. <em>We keep it small.</em>
          </h2>
        </div>
        <div className="editorial-body">
          <div className="reveal" style={{ transitionDelay: "80ms" }}>
            <p className="editorial-lede">
              A detector that always says “confident” is not useful on a crusher deck. This prototype reports a size
              only when a calibration profile matches the frame, and reports the uncertainty that comes with it.
              Everything else is labelled as pixel geometry or as missing data.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/system-health"
                className="inline-flex h-9 items-center gap-2 border border-[#1d1a15]/25 px-3.5 text-[11px] uppercase tracking-[0.12em] transition-colors hover:border-[#1d1a15]/60"
              >
                Inspect system health <ArrowUpRight size={12} />
              </Link>
              <Link
                to="/analytics"
                className="inline-flex h-9 items-center gap-2 border border-transparent px-1 text-[11px] uppercase tracking-[0.12em] underline decoration-[#1d1a15]/30 underline-offset-4 hover:decoration-[#1d1a15]"
              >
                See how metrics are defined
              </Link>
            </div>
          </div>
          <div className="editorial-columns reveal" style={{ transitionDelay: "160ms" }}>
            <div className="editorial-column">
              <h4>Measurement</h4>
              <p>
                Millimetres come from a versioned calibration and the region's longest projected axis. A resolution
                mismatch is refused, not rescaled.
              </p>
            </div>
            <div className="editorial-column">
              <h4>Confidence</h4>
              <p>
                The baseline detector does not emit a calibrated confidence, so none is shown. Shape regularity is a
                geometric quality, never a probability.
              </p>
            </div>
            <div className="editorial-column">
              <h4>Outcomes</h4>
              <p>
                Downtime enters analytics only when a person records it. Simulated scenarios are marked hypothetical
                and write nothing.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="chapter showcase" id="workspace">
        <p className="chapter-kicker reveal">06 · the workspace</p>
        <h2 className="chapter-title reveal" style={{ transitionDelay: "60ms" }}>
          The screens are the argument.
        </h2>
        <p className="chapter-lede reveal" style={{ transitionDelay: "120ms" }}>
          Real captures from this build, not composites. Every one of them opens the working route behind it, with the
          demonstration records already in place.
        </p>

        <div className="showcase-grid">
          {SHOTS.map((shot, index) => (
            <Link
              to={shot.href}
              key={shot.src}
              className={`shot reveal ${shot.span ? "lg:col-span-2" : ""}`}
              style={{ transitionDelay: `${index * 70}ms` }}
            >
              <img src={shot.src} alt={`${shot.title} screen of the OreSentinel workspace`} loading="lazy" />
              <span className="shot-body">
                <span>
                  <span className="shot-title">{shot.title}</span>
                  <span className="ml-2 text-[10.5px] text-white/35">{shot.note}</span>
                </span>
                <ArrowUpRight size={13} className="text-copper/70" />
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-4 text-[9.5px] leading-relaxed text-white/30">
          Captured at 1440 × 900 from the running prototype. The demonstration data visible in these screens is
          synthetic and labelled as such inside the application.
        </p>
      </section>

      <section className="cta">
        <h2 className="cta-title">Look closer at what the feed is telling you.</h2>
        <div className="cta-actions">
          <Link
            to="/login"
            className="inline-flex h-11 items-center gap-2 border border-copper/60 bg-copper/12 px-6 text-[12.5px] font-medium text-[#f3e9da] transition-colors hover:bg-copper/20"
          >
            Open workspace <ArrowUpRight size={14} />
          </Link>
          <a
            href="#perception"
            onClick={(event) => {
              event.preventDefault();
              jump("perception");
            }}
            className="inline-flex h-11 items-center border border-white/15 px-6 text-[12.5px] text-white/70 transition-colors hover:border-white/35 hover:text-white"
          >
            Read the chain again
          </a>
        </div>
        <p className="mx-auto mt-6 max-w-[52ch] text-[10px] leading-relaxed text-white/30">
          Human-reviewed decision support. This prototype issues no control commands, connects to no plant network and
          makes no claim of certified performance.
        </p>
      </section>

      <footer className="landing-footer">
        <div>
          <div className="mb-1 flex items-center gap-2 text-white/70">
            <img src="/assets/brand/emblem.svg" alt="" className="h-6 w-6" />
            <span className="text-[10px] font-semibold tracking-[0.2em]">ORESENTINEL</span>
          </div>
          Concept prototype for Tata Steel Women of Mettle 2026. Built with original code, synthetic bench scenes and
          documented generated imagery.
        </div>
        <nav aria-label="Footer">
          <Link to="/dashboard">Workspace</Link>
          <Link to="/system-health">System health</Link>
          <Link to="/analytics">Analytics</Link>
          <Link to="/settings">Settings</Link>
        </nav>
      </footer>

      <style>{`
        @keyframes nav-in {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 0.7; transform: none; }
        }
        .nav-links a { opacity: 0.7; }
      `}</style>
    </div>
  );
}
