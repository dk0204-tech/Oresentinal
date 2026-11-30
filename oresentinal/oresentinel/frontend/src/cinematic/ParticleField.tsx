import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useUi } from "../stores/ui";

type FormationId = "boulder" | "crusher" | "conveyor" | "network";

const FORMATIONS: { id: FormationId; label: string; note: string }[] = [
  { id: "boulder", label: "Material", note: "A single oversize block, reconstructed from a contour." },
  { id: "crusher", label: "Machine", note: "The same vertices read as a crushing chamber." },
  { id: "conveyor", label: "Flow", note: "Material moving along the feed path." },
  { id: "network", label: "Record", note: "Evidence, assessment, alert and outcome linked." },
];

const COUNTS: Record<string, number> = { HIGH: 60000, BALANCED: 26000, LOW: 8000, STATIC: 0 };
const MORPH_SECONDS = 1.7;

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function makeFormation(id: FormationId, count: number): Float32Array {
  const positions = new Float32Array(count * 3);
  const rng = random(id === "boulder" ? 7 : id === "crusher" ? 19 : id === "conveyor" ? 31 : 47);

  for (let index = 0; index < count; index += 1) {
    const i = index * 3;
    if (id === "boulder") {
      // Irregular rounded mass: spherical shell with low-frequency perturbation.
      const theta = rng() * Math.PI * 2;
      const phi = Math.acos(2 * rng() - 1);
      const ripple = 1 + 0.16 * Math.sin(theta * 3.1) * Math.cos(phi * 2.4) + 0.08 * (rng() - 0.5);
      const radius = 1.55 * ripple;
      positions[i] = Math.sin(phi) * Math.cos(theta) * radius * 1.22;
      positions[i + 1] = Math.cos(phi) * radius * 0.86;
      positions[i + 2] = Math.sin(phi) * Math.sin(theta) * radius;
    } else if (id === "crusher") {
      // Open tapered shell: the visual language of a gyratory chamber.
      const angle = rng() * Math.PI * 2;
      const height = rng();
      const radius = 0.42 + height * 1.15;
      positions[i] = Math.cos(angle) * radius;
      positions[i + 1] = (height - 0.5) * 2.4;
      positions[i + 2] = Math.sin(angle) * radius;
    } else if (id === "conveyor") {
      // Long sloped band with granular scatter above it.
      const along = rng();
      const across = rng() - 0.5;
      const scatter = rng() * 0.16;
      positions[i] = (along - 0.5) * 5.4;
      positions[i + 1] = (along - 0.5) * -1.25 + scatter;
      positions[i + 2] = across * 1.05 + Math.sin(along * 9) * 0.04;
    } else {
      // Sparse three-dimensional lattice: nodes and their connecting axes.
      const lane = Math.floor(rng() * 5) - 2;
      const depth = Math.floor(rng() * 4) - 1.5;
      const along = rng() - 0.5;
      if (rng() > 0.55) {
        positions[i] = along * 4.6;
        positions[i + 1] = lane * 0.52;
        positions[i + 2] = depth * 0.62;
      } else {
        positions[i] = (Math.floor(along * 5) / 5 - 0.4) * 4.6;
        positions[i + 1] = (rng() - 0.5) * 2.1;
        positions[i + 2] = (rng() - 0.5) * 1.9;
      }
    }
  }
  return positions;
}

export default function ParticleField({ onReady }: { onReady?: () => void }) {
  const quality = useUi((state) => state.quality);
  const reduceMotion = useUi((state) => state.reduceMotion);
  const mountRef = useRef<HTMLDivElement>(null);
  const [formation, setFormation] = useState<FormationId>("boulder");
  const [visible, setVisible] = useState(false);
  const [fallback, setFallback] = useState(false);
  const formationRef = useRef<FormationId>("boulder");
  const count = COUNTS[quality] ?? 26000;

  useEffect(() => {
    const node = mountRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.05 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    formationRef.current = formation;
  }, [formation]);

  useEffect(() => {
    if (!count || reduceMotion || !mountRef.current) {
      setFallback(true);
      return;
    }
    setFallback(false);
    const mount = mountRef.current;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: quality === "HIGH", alpha: false, powerPreference: "low-power" });
    } catch {
      setFallback(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === "HIGH" ? 2 : 1.5));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor("#070808", 1);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2("#070808", 0.16);

    const camera = new THREE.PerspectiveCamera(42, mount.clientWidth / mount.clientHeight, 0.1, 40);
    camera.position.set(0, 0.4, 6.4);

    const geometry = new THREE.BufferGeometry();
    const initial = makeFormation("boulder", count);
    geometry.setAttribute("position", new THREE.BufferAttribute(initial, 3));
    const colors = new Float32Array(count * 3);
    const ash = new THREE.Color("#8f9490");
    const copper = new THREE.Color("#d28c5b");
    for (let i = 0; i < count; i += 1) {
      const blend = Math.pow(Math.random(), 3);
      const color = ash.clone().lerp(copper, blend * 0.9);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: quality === "LOW" ? 0.028 : 0.019,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    const group = new THREE.Group();
    group.add(points);
    scene.add(group);

    let target = initial;
    let morphStart = 0;
    let from = initial;
    let raf = 0;

    const sync = () => {
      const next = formationRef.current;
      if (next === current) return;
      from = (geometry.getAttribute("position").array as Float32Array).slice();
      target = makeFormation(next, count);
      morphStart = performance.now();
      current = next;
    };
    let current: FormationId = "boulder";

    const start = performance.now();
    const intro = () => {
      const elapsed = (performance.now() - start) / 1000;
      const progress = Math.min(1, elapsed / 1.35);
      const eased = 1 - Math.pow(1 - progress, 3);
      group.scale.setScalar(1.32 - 0.32 * eased);
      group.rotation.y = -0.35 + 0.35 * eased;
      return progress >= 1;
    };
    let introDone = false;

    const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
    const array = positions.array as Float32Array;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      if (!visible) return;
      const t = performance.now() / 1000;
      if (!introDone) introDone = intro();
      sync();
      if (morphStart) {
        const elapsed = (performance.now() - morphStart) / 1000;
        const raw = Math.min(1, elapsed / MORPH_SECONDS);
        const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
        for (let index = 0; index < array.length; index += 1) {
          array[index] = from[index] + (target[index] - from[index]) * eased;
        }
        positions.needsUpdate = true;
        if (raw >= 1) morphStart = 0;
      }
      group.rotation.y += 0.0009;
      group.rotation.x = Math.sin(t * 0.16) * 0.08;
      camera.position.z = 6.4 + Math.sin(t * 0.12) * 0.12;
      renderer.render(scene, camera);
    };

    const onResize = () => {
      if (!mount.clientWidth) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    const onPointer = (event: PointerEvent) => {
      const x = (event.clientX / window.innerWidth - 0.5) * 0.24;
      const y = (event.clientY / window.innerHeight - 0.5) * 0.14;
      points.rotation.y += (x - points.rotation.y) * 0.02;
      points.rotation.x += (-y - points.rotation.x) * 0.02;
    };

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);
    window.addEventListener("pointermove", onPointer, { passive: true });
    animate();
    onReady?.();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointer);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
    };
  }, [count, quality, reduceMotion, onReady, visible]);

  const active = FORMATIONS.find((item) => item.id === formation) ?? FORMATIONS[0];

  return (
    <div className="particles" ref={mountRef}>
      {fallback ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <FormationStill id={formation} />
        </div>
      ) : null}
      <div className="particles-count">
        {fallback ? "STATIC FORMATION" : `${count.toLocaleString("en-IN")} VERTICES`}
        <br />
        {quality} TIER
      </div>
      <div className="particles-copy">
        <div>
          <div className="chapter-kicker">03 · formation</div>
          <h2 className="chapter-title" style={{ fontSize: "clamp(28px, 4vw, 54px)", maxWidth: "18ch" }}>
            One record. Four ways to read it.
          </h2>
          <p className="chapter-lede" style={{ maxWidth: "38ch" }}>
            {active.note} The scene is generated in the browser, not a video, and it pauses when it leaves the
            viewport.
          </p>
        </div>
        <div className="formation-list" role="group" aria-label="Particle formation">
          {FORMATIONS.map((item) => (
            <button
              key={item.id}
              className="formation-button"
              aria-pressed={formation === item.id}
              onClick={() => setFormation(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function FormationStill({ id }: { id: FormationId }) {
  const dots = Array.from({ length: 240 }).map((_, index) => {
    const angle = (index / 240) * Math.PI * 2;
    const radius = 120 + Math.sin(angle * 3.1) * 18 + Math.cos(angle * 2.3) * 10;
    return [
      250 + Math.cos(angle) * radius * 1.2,
      210 + Math.sin(angle) * radius * 0.72,
    ];
  });
  return (
    <svg viewBox="0 0 500 420" className="h-full w-full max-w-[720px]" role="img" aria-label={`Static particle formation: ${id}`}>
      <defs>
        <radialGradient id="particleGlow" cx="50%" cy="50%">
          <stop offset="0%" stopColor="rgba(210,140,91,0.22)" />
          <stop offset="100%" stopColor="rgba(210,140,91,0)" />
        </radialGradient>
      </defs>
      <circle cx="250" cy="210" r="190" fill="url(#particleGlow)" />
      {dots.map(([x, y], index) => (
        <circle key={index} cx={x} cy={y} r={index % 7 === 0 ? 1.4 : 0.9} fill={index % 9 === 0 ? "#d28c5b" : "#8f9490"} opacity={0.3 + (index % 5) * 0.1} />
      ))}
      <text x="250" y="400" textAnchor="middle" fill="#5d666b" fontSize="8" fontFamily="Plex Mono, monospace" letterSpacing="2">
        REDUCED MOTION — STATIC COMPOSITION
      </text>
    </svg>
  );
}
