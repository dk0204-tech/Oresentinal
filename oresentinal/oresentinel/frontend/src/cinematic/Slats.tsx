import { useEffect, useRef } from "react";
import { useUi } from "../stores/ui";

const COUNT = 52;

export function Slats() {
  const containerRef = useRef<HTMLDivElement>(null);
  const slatsRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useUi((state) => state.reduceMotion);

  useEffect(() => {
    const container = slatsRef.current;
    const wrap = containerRef.current;
    if (!container || !wrap) return;

    const layout = () => {
      const total = container.clientWidth;
      const slats = Array.from(container.children) as HTMLElement[];
      const gap = 3;
      const width = (total - gap * (slats.length - 1)) / slats.length;
      slats.forEach((slat, index) => {
        const image = slat.firstElementChild as HTMLElement | null;
        if (!image) return;
        image.style.backgroundSize = `${total}px ${wrap.clientHeight}px`;
        image.style.backgroundPosition = `${-(index * (width + gap))}px 50%`;
      });
    };

    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(container);

    let frame = 0;
    const update = () => {
      frame = 0;
      if (reduceMotion) return;
      const bounds = wrap.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (window.innerHeight - bounds.top) / (window.innerHeight + bounds.height)));
      const slats = Array.from(container.children) as HTMLElement[];
      slats.forEach((slat, index) => {
        const lag = index / slats.length;
        slat.style.transform = `translateY(${(progress - 0.5) * (1 - lag) * 18}px)`;
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [reduceMotion]);

  return (
    <section
      ref={containerRef}
      className="slats-wrap"
      id="material"
      aria-label="Material study"
    >
      <div className="slats" ref={slatsRef} aria-hidden>
        {Array.from({ length: COUNT }).map((_, index) => (
          <div className="slat" key={index}>
            <div className="slat-image" />
          </div>
        ))}
      </div>
      <div className="slats-caption">
        <div>
          <div className="chapter-kicker">04 · material</div>
          <p className="slats-quote">
            “The difference between a nuisance and a stoppage is often one measurement.”
          </p>
        </div>
        <div className="max-w-[26ch] text-[10.5px] leading-relaxed text-white/45">
          <p>
            A still is not a size. OreSentinel separates what the camera saw from what it can defend: pixels first,
            millimetres only with a calibration that matches the frame.
          </p>
        </div>
      </div>
    </section>
  );
}
