import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Maximize2, RotateCcw, SplitSquareVertical } from "lucide-react";
import type { Equipment } from "../../services/types";
import { useUi } from "../../stores/ui";
import { Badge, IconButton, cn } from "../ui";

const DPR: Record<string, [number, number]> = {
  HIGH: [1, 2],
  BALANCED: [1, 1.5],
  LOW: [0.75, 1],
};

function useWebGLSupport(): boolean {
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      setSupported(Boolean(context));
    } catch {
      setSupported(false);
    }
  }, []);
  return supported;
}

const steel = { color: "#2b3134", metalness: 0.85, roughness: 0.42 };
const darkSteel = { color: "#1c2124", metalness: 0.75, roughness: 0.5 };
const copper = { color: "#a85d39", metalness: 0.9, roughness: 0.3, emissive: "#5c2a13", emissiveIntensity: 0.35 };

function Annotated({
  position,
  active,
  onClick,
  children,
}: {
  label: string;
  position: [number, number, number];
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <group>
      {children}
      <mesh position={position} onClick={onClick}>
        <sphereGeometry args={[active ? 0.055 : 0.032, 12, 12]} />
        <meshStandardMaterial
          color={active ? "#f0b483" : "#d28c5b"}
          emissive={active ? "#d28c5b" : "#7a4526"}
          emissiveIntensity={active ? 1.6 : 0.7}
        />
      </mesh>
      {active ? (
        <mesh position={position} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.09, 0.105, 24]} />
          <meshBasicMaterial color="#d28c5b" side={THREE.DoubleSide} transparent opacity={0.7} />
        </mesh>
      ) : null}
    </group>
  );
}

function Gyratory({ exploded, highlight }: { exploded: boolean; highlight: string | null }) {
  const upper = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!upper.current) return;
    const target = exploded ? 1.35 : 0;
    upper.current.position.y += (target - upper.current.position.y) * 0.08;
  });
  return (
    <group position={[0, -0.15, 0]}>
      <mesh position={[0, -1.1, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.15, 1.35, 0.22, 48]} />
        <meshStandardMaterial {...darkSteel} />
      </mesh>
      <mesh position={[0, 0.25, 0]} rotation={[0, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.95, 0.72, 1.5, 40, 1, true]} />
        <meshStandardMaterial {...steel} side={THREE.DoubleSide} />
      </mesh>
      <Annotated label="Feed opening" position={[0, 1.12, 0]} active={highlight === "feed"}>
        <mesh position={[0, 0.98, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.97, 0.06, 12, 48]} />
          <meshStandardMaterial {...copper} />
        </mesh>
      </Annotated>
      <group ref={upper}>
        <mesh position={[0, 1.55, 0]} castShadow>
          <cylinderGeometry args={[0.42, 0.62, 1.15, 36]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        <mesh position={[0, 2.16, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.08, 24]} />
          <meshStandardMaterial {...copper} />
        </mesh>
        <Annotated label="Mantle" position={[0.85, 1.6, 0]} active={highlight === "mantle"}>
          <mesh position={[0.62, 1.62, 0]} rotation={[0, 0, -0.28]}>
            <boxGeometry args={[0.06, 0.95, 0.5]} />
            <meshStandardMaterial color="#3a4247" metalness={0.8} roughness={0.45} />
          </mesh>
        </Annotated>
      </group>
      <mesh position={[0, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.72, 0.035, 10, 40]} />
        <meshStandardMaterial {...copper} />
      </mesh>
      <Annotated label="Sensor ring" position={[1.35, 0.35, 0.5]} active={highlight === "sensor"}>
        <mesh position={[1.24, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.34, 0.045, 12, 32]} />
          <meshStandardMaterial {...copper} />
        </mesh>
        <mesh position={[1.24, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.34, 32]} />
          <meshStandardMaterial color="#0d1113" metalness={0.4} roughness={0.8} />
        </mesh>
      </Annotated>
      <Annotated label="Discharge" position={[-1.15, -1.35, 0]} active={highlight === "discharge"}>
        <mesh position={[-0.95, -0.75, 0]} rotation={[0, 0, 0.55]}>
          <boxGeometry args={[0.75, 0.12, 1.1]} />
          <meshStandardMaterial {...steel} />
        </mesh>
      </Annotated>
      <mesh position={[-0.05, -0.55, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 2.6, 8]} />
        <meshStandardMaterial color="#3d474c" metalness={0.8} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Jaw({ exploded, highlight }: { exploded: boolean; highlight: string | null }) {
  const moving = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!moving.current) return;
    const target = exploded ? 0.42 : 0;
    moving.current.position.x += (target - moving.current.position.x) * 0.08;
  });
  return (
    <group position={[0, -0.2, 0]} rotation={[0, -0.2, 0]}>
      <mesh position={[0, -1.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 0.18, 1.5]} />
        <meshStandardMaterial {...darkSteel} />
      </mesh>
      <Annotated label="Fixed jaw" position={[0.85, 0.9, 0]} active={highlight === "fixed"}>
        <mesh position={[0.55, 0.25, 0]} rotation={[0, 0, -0.12]} castShadow>
          <boxGeometry args={[0.16, 2.2, 1.2]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        {Array.from({ length: 7 }).map((_, index) => (
          <mesh key={index} position={[0.44, -0.7 + index * 0.32, 0]} rotation={[0, 0, -0.12]}>
            <boxGeometry args={[0.1, 0.08, 1.16]} />
            <meshStandardMaterial {...copper} />
          </mesh>
        ))}
      </Annotated>
      <group ref={moving}>
        <Annotated label="Swing jaw" position={[-1.0, 0.9, 0]} active={highlight === "swing"}>
          <mesh position={[-0.55, 0.25, 0]} rotation={[0, 0, 0.1]} castShadow>
            <boxGeometry args={[0.16, 2.2, 1.2]} />
            <meshStandardMaterial {...steel} />
          </mesh>
          {Array.from({ length: 7 }).map((_, index) => (
            <mesh key={index} position={[-0.44, -0.7 + index * 0.32, 0]} rotation={[0, 0, 0.1]}>
              <boxGeometry args={[0.1, 0.08, 1.16]} />
              <meshStandardMaterial {...copper} />
            </mesh>
          ))}
        </Annotated>
      </group>
      <Annotated label="Drive flywheel" position={[-1.45, -0.55, 0]} active={highlight === "flywheel"}>
        <mesh position={[-1.35, -0.35, 0]} rotation={[0, Math.PI / 2, 0]}>
          <cylinderGeometry args={[0.62, 0.62, 0.16, 36]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        <mesh position={[-1.35, -0.35, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.62, 0.05, 8, 36]} />
          <meshStandardMaterial {...copper} />
        </mesh>
      </Annotated>
      <Annotated label="Feed opening" position={[0, 1.55, 0]} active={highlight === "feed"}>
        <mesh position={[0, 1.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.62, 0.7, 32, 1, 0, Math.PI]} />
          <meshStandardMaterial color="#d28c5b" side={THREE.DoubleSide} />
        </mesh>
      </Annotated>
      <mesh position={[0, -0.9, 0.0]}>
        <boxGeometry args={[1.9, 0.06, 1.15]} />
        <meshStandardMaterial color="#171c1e" metalness={0.5} roughness={0.7} />
      </mesh>
    </group>
  );
}

function Cone({ exploded, highlight }: { exploded: boolean; highlight: string | null }) {
  const bowl = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!bowl.current) return;
    const target = exploded ? 0.85 : 0;
    bowl.current.position.y += (target - bowl.current.position.y) * 0.08;
  });
  return (
    <group position={[0, -0.35, 0]}>
      <mesh position={[0, -1.0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.05, 1.15, 0.2, 40]} />
        <meshStandardMaterial {...darkSteel} />
      </mesh>
      <mesh position={[0, -0.15, 0]} castShadow>
        <coneGeometry args={[0.78, 1.5, 36]} />
        <meshStandardMaterial {...steel} />
      </mesh>
      <Annotated label="Mantle" position={[0.8, -0.2, 0]} active={highlight === "mantle"}>
        <mesh position={[0.05, -0.05, 0]}>
          <coneGeometry args={[0.96, 1.45, 36, 1, true]} />
          <meshStandardMaterial color="#3a4247" side={THREE.DoubleSide} metalness={0.8} roughness={0.45} />
        </mesh>
      </Annotated>
      <group ref={bowl}>
        <Annotated label="Bowl liner" position={[1.15, 0.75, 0]} active={highlight === "bowl"}>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[1.05, 0.86, 0.85, 36, 1, true]} />
            <meshStandardMaterial color="#454e53" metalness={0.85} roughness={0.4} side={THREE.DoubleSide} />
          </mesh>
        </Annotated>
        <Annotated label="Feed hopper" position={[0, 1.6, 0]} active={highlight === "feed"}>
          <mesh position={[0, 1.25, 0]}>
            <cylinderGeometry args={[0.95, 0.55, 0.6, 32, 1, true]} />
            <meshStandardMaterial {...steel} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 1.55, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.95, 0.035, 10, 40]} />
            <meshStandardMaterial {...copper} />
          </mesh>
        </Annotated>
      </group>
      <Annotated label="Discharge belt" position={[-1.2, -1.15, 0]} active={highlight === "discharge"}>
        <mesh position={[-0.75, -0.95, 0]} rotation={[0, 0, 0.12]}>
          <boxGeometry args={[1.6, 0.08, 0.8]} />
          <meshStandardMaterial color="#20262a" metalness={0.4} roughness={0.8} />
        </mesh>
      </Annotated>
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 1.7, 10]} />
        <meshStandardMaterial {...copper} />
      </mesh>
    </group>
  );
}

const ANNOTATIONS: Record<string, { id: string; label: string; note: string }[]> = {
  gyratory: [
    { id: "feed", label: "Feed opening", note: "Material enters here. The configured maximum threshold compares against this opening." },
    { id: "mantle", label: "Mantle", note: "Conceptual wear surface. Real geometry and clearances are not modelled." },
    { id: "sensor", label: "Sensor position", note: "Illustrative camera ring above the feed. No camera is connected in this prototype." },
    { id: "discharge", label: "Discharge", note: "Material leaves after size reduction. Downtime is recorded against the whole unit." },
  ],
  jaw: [
    { id: "feed", label: "Feed opening", note: "Material enters the V between the jaws." },
    { id: "fixed", label: "Fixed jaw", note: "Conceptual fixed plate with liner teeth." },
    { id: "swing", label: "Swing jaw", note: "Conceptual moving plate. The exploded view separates the plates for inspection." },
    { id: "flywheel", label: "Drive flywheel", note: "Illustrative drive element, not a mechanical drawing." },
  ],
  cone: [
    { id: "feed", label: "Feed hopper", note: "Secondary feed entry. Cone thresholds are much tighter than primary." },
    { id: "mantle", label: "Mantle", note: "Conceptual crushing cone." },
    { id: "bowl", label: "Bowl liner", note: "Conceptual bowl. Exploded view lifts the bowl assembly." },
    { id: "discharge", label: "Discharge", note: "Product leaves to the next stage." },
  ],
};

function Rig({ view }: { view: number }) {
  const { camera } = useThree();
  const target = useMemo(() => {
    const positions: [number, number, number][] = [
                    [3.4, 2.3, 4.6],
      [-3.9, 1.9, 3.6],
      [0.4, 3.4, 4.4],
    ];
    return new THREE.Vector3(...positions[view % positions.length]);
  }, [view]);
  useFrame(() => {
    camera.position.lerp(target, 0.06);
    camera.lookAt(0, 0.35, 0);
  });
  return null;
}

function Model({ kind, exploded, highlight }: { kind: string; exploded: boolean; highlight: string | null }) {
  if (kind === "jaw") return <Jaw exploded={exploded} highlight={highlight} />;
  if (kind === "cone") return <Cone exploded={exploded} highlight={highlight} />;
  return <Gyratory exploded={exploded} highlight={highlight} />;
}

function SchematicFallback({ equipment }: { equipment: Equipment | undefined }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_50%_35%,rgba(210,140,91,0.10),transparent_60%)] px-6 text-center">
      <svg viewBox="0 0 220 170" className="h-[170px] w-[220px]" role="img" aria-label={`Static schematic of ${equipment?.name ?? "equipment"}`}>
        <rect x="1" y="1" width="218" height="168" fill="none" stroke="#343d42" />
        <path d="M60 40 L160 40 L140 100 L80 100 Z" fill="#1c2124" stroke="#4a555c" />
        <path d="M80 100 L140 100 L150 140 L70 140 Z" fill="#22292c" stroke="#4a555c" />
        <circle cx="110" cy="52" r="26" fill="none" stroke="#a85d39" strokeWidth="1.4" strokeDasharray="4 3" />
        <line x1="20" y1="150" x2="200" y2="150" stroke="#343d42" />
        <text x="110" y="126" textAnchor="middle" fill="#a8a6a0" fontSize="8" fontFamily="Plex Mono, monospace">
          {equipment?.code ?? "EQUIPMENT"}
        </text>
        <text x="110" y="164" textAnchor="middle" fill="#5d666b" fontSize="7" fontFamily="Plex Mono, monospace">
          WEBGL UNAVAILABLE — STATIC DIAGRAM
        </text>
      </svg>
      <p className="max-w-[34ch] text-[11px] text-muted">
        The interactive model needs WebGL. Every other control still works; the schematic shows the same configured
        thresholds and annotations.
      </p>
    </div>
  );
}

export function EquipmentViewer({
  equipment,
  compact,
}: {
  equipment: Equipment | undefined;
  compact?: boolean;
}) {
  const quality = useUi((state) => state.quality);
  const reduceMotion = useUi((state) => state.reduceMotion);
  const supported = useWebGLSupport();
  const [exploded, setExploded] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [view, setView] = useState(0);
  const [visible, setVisible] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const controls = useRef<any>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.05 });
    observer.observe(node);
    const onVisibility = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    setExploded(false);
    setHighlight(null);
    setView(0);
    controls.current?.reset();
  }, [equipment?.id]);

  const annotations = ANNOTATIONS[equipment?.kind ?? "gyratory"] ?? ANNOTATIONS.gyratory;
  const staticMode = !supported || quality === "STATIC";
  const activeNote = annotations.find((item) => item.id === highlight);

  return (
    <div className="relative flex h-full min-h-[320px] flex-col">
      <div ref={containerRef} className="relative flex-1">
        {staticMode ? (
          <SchematicFallback equipment={equipment} />
        ) : (
          <Canvas
            dpr={DPR[quality] ?? [1, 1.5]}
            frameloop={visible && !reduceMotion ? "always" : "demand"}
            camera={{ position: [3.4, 2.3, 4.6], fov: 40 }}
            gl={{ antialias: quality !== "LOW", powerPreference: "low-power" }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener("webglcontextlost", (event) => {
                event.preventDefault();
              });
            }}
          >
            <color attach="background" args={["#0b0e0f"]} />
            <fog attach="fog" args={["#0b0e0f", 8, 16]} />
            <ambientLight intensity={0.6} />
            <directionalLight position={[4, 6, 3]} intensity={1.5} color="#e4d9ca" />
            <directionalLight position={[-5, 2, -3]} intensity={0.7} color="#6d8b9c" />
            <pointLight position={[2.2, 1.4, 2.5]} intensity={10} distance={7} color="#d28c5b" />
            <Suspense fallback={null}>
              <Model kind={equipment?.kind ?? "gyratory"} exploded={exploded} highlight={highlight} />
            </Suspense>
            <Rig view={reduceMotion ? 0 : view} />
            <OrbitControls
              ref={controls}
              enablePan={false}
              minDistance={4}
              maxDistance={9}
              minPolarAngle={0.5}
              maxPolarAngle={1.62}
              enableDamping={!reduceMotion}
              dampingFactor={0.08}
            />
            <gridHelper args={[12, 24, "#232a2d", "#171d20"]} position={[0, -1.32, 0]} />
          </Canvas>
        )}
        {!staticMode ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-void/70 to-transparent" />
        ) : null}
      </div>

      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1">
        <Badge tone="copper">Conceptual model</Badge>
        <span className="mono text-[9.5px] uppercase tracking-[0.14em] text-muted/60">
          {equipment?.code ?? "—"} · not to scale
        </span>
      </div>

      {!staticMode ? (
        <div className="absolute right-2 top-2 flex gap-1">
          <IconButton label="Reset view" onClick={() => controls.current?.reset()}>
            <RotateCcw size={13} />
          </IconButton>
          <IconButton
            label="Rotate viewpoint"
            onClick={() => setView((value) => value + 1)}
          >
            <Maximize2 size={13} />
          </IconButton>
          <button
            onClick={() => setExploded((value) => !value)}
            aria-pressed={exploded}
            className={cn(
              "flex h-8 items-center gap-1 border px-2 text-[10px] uppercase tracking-[0.08em] transition-colors",
              exploded ? "border-copper/60 bg-copper/10 text-copper" : "border-line text-muted hover:text-mineral",
            )}
          >
            <SplitSquareVertical size={12} /> Exploded
          </button>
        </div>
      ) : null}

      {!compact ? (
        <div className="border-t border-line/50 px-3 py-2">
          <div className="flex flex-wrap gap-1">
            {annotations.map((item) => (
              <button
                key={item.id}
                onClick={() => setHighlight(highlight === item.id ? null : item.id)}
                className={cn(
                  "border px-2 py-[3px] text-[10px] uppercase tracking-[0.08em] transition-colors",
                  highlight === item.id
                    ? "border-copper/60 bg-copper/10 text-copper"
                    : "border-line/60 text-muted hover:border-copper/40 hover:text-mineral",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 min-h-[30px] text-[10.5px] leading-snug text-muted/80">
            {activeNote?.note ?? "Select an annotation to read what it represents. Geometry is illustrative only."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
