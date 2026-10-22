import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GripVertical, RotateCcw } from "lucide-react";
import { CONTROLS, DEFAULT_WEIGHTS } from "../shared/art";
import type { Weights } from "../shared/types";
import { WeightControl } from "./WeightControl";
import { controlDescription, controlStrengthOffset } from "../shared/control-semantics";
import { inheritedValueLabel, isDirectionParameter, isInheritedControl, LIGHTING_DIRECTIONS } from "../shared/direction-parameters";
import { ParameterSample } from "./ParameterSample";
import { fitSamplePair } from "./sample-layout";

const ORDER_KEY = "stronghold.direction-control-order";
const controlKeys = CONTROLS.map(([key]) => key);
type ControlKey = (typeof controlKeys)[number];
const COMMON_CONTROL_KEYS = new Set<ControlKey>(["texture", "outlines", "structure"]);
const sampleUrls = import.meta.glob<string>(
  "../../resources/references/property_samples/*.png",
  { eager: true, query: "?url", import: "default" },
);
const sampleUrl = (name: string) =>
  sampleUrls[`../../resources/references/property_samples/${name}.png`];

function savedOrder(): ControlKey[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(ORDER_KEY) || "[]");
    if (Array.isArray(saved)) {
      const known = saved.filter((key): key is ControlKey => controlKeys.includes(key));
      return [...new Set([...known, ...controlKeys])];
    }
  } catch { /* A missing or damaged preference falls back to the default order. */ }
  return [...controlKeys];
}

// These two schematic samples demonstrate drawing treatments without a paid request.
function DrawingSample({ property, more }: { property: ControlKey; more: boolean }) {
  const id = useId().replaceAll(":", "");
  const vector = property === "svg_style" && more;
  const gradient = property === "gradient_colors" && more;
  return <svg viewBox="0 0 200 200" role="img" aria-label={`${more ? "More" : "Less"} ${property === "svg_style" ? "SVG drawing style" : "gradient colors"} sample`}>
    <defs>
      <linearGradient id={`${id}-stone`} x2=".9" y2="1">
        <stop stopColor="#b1ac8b" /><stop offset="1" stopColor="#656b55" />
      </linearGradient>
      <linearGradient id={`${id}-leaf`} x2=".7" y2="1">
        <stop stopColor="#939a58" /><stop offset="1" stopColor="#45583c" />
      </linearGradient>
    </defs>
    <rect width="200" height="200" fill="#363e2c" />
    <path d="M0 151L200 135V200H0Z" fill="#53503b" />
    <ellipse cx="99" cy="162" rx="66" ry="13" fill="#252d23" opacity=".65" />
    <g stroke="#292e24" strokeWidth={vector ? 2 : 2.6} strokeLinejoin="round">
      <path d={vector ? "M38 112H162V158H38Z" : "M38 113L79 111L120 114L162 112L160 157L118 159L78 157L39 159Z"}
        fill={gradient ? `url(#${id}-stone)` : "#8e9174"} />
      <path d="M39 143H160V158H39Z" fill="#5d6852" opacity={gradient ? .2 : 1} stroke="none" />
      <path d="M36 110H165V123H36Z" fill="#a4a58a" />
      <path d="M40 132H159M67 124V132M117 124V132M92 132V146M48 146H154M68 146V157M128 146V157" fill="none" strokeWidth="1.5" />
      <path d="M91 111L94 74L107 73L112 111Z" fill="#74664b" />
      <path d={vector ? "M51 69Q47 44 75 42Q79 22 100 33Q122 19 135 44Q159 48 151 71Q164 95 139 102Q121 118 101 102Q72 118 61 98Q39 94 51 69Z" : "M51 70L47 60L54 50L53 44L72 43L77 30L91 32L100 28L112 31L121 27L132 35L135 45L148 45L156 57L150 71L158 85L151 97L139 101L130 111L114 108L101 102L89 109L73 109L61 98L47 95L43 83Z"}
        fill={gradient ? `url(#${id}-leaf)` : "#78844e"} />
      {!gradient && <path d="M50 81Q76 99 96 87Q127 104 154 80L150 97L137 101L129 109L114 107L101 101L87 108L73 108L61 97L48 94Z" fill="#4e6241" stroke="none" />}
      <path d="M66 64Q78 51 89 57M110 53Q128 47 135 65M84 77Q95 69 104 78" fill="none" stroke="#a0a76b" strokeWidth={vector ? 2 : 2.6} />
      {!vector && <path d="M46 116L57 114M139 115L151 117M53 151L60 150M144 136L150 138M59 69L65 65M117 91L122 94" fill="none" strokeWidth="1" />}
    </g>
    <path d="M19 160L24 146L27 161M174 165L178 151L181 164" stroke="#88935c" strokeWidth="2" fill="none" />
  </svg>;
}

function Sample({ property, more }: { property: ControlKey; more: boolean }) {
  if (isDirectionParameter(property)) return <ParameterSample property={property} more={more} />;
  if (property === "svg_style" || property === "gradient_colors") {
    return <DrawingSample property={property} more={more} />;
  }
  const separate = sampleUrl(`${property}_${more ? "with" : "without"}`);
  return <div className={`property-sample-image${separate ? "" : " comparison"}${more ? " more" : ""}`}>
    <img src={separate || sampleUrl(`${property}_comparison`)}
      alt={`${more ? "More" : "Less"} ${CONTROLS.find(([key]) => key === property)![1]}`} draggable={false} />
  </div>;
}

export function DirectionSliders({ baseline, targets, onChange, allowedKeys, parentTargets, surfaceLabel = "TERRAIN SURFACE" }: {
  allowedKeys?: string[];
  surfaceLabel?: string;
  baseline: Weights;
  targets: Weights;
  parentTargets?: Weights;
  onChange: (targets: Weights) => void;
}) {
  const [order, setOrder] = useState(savedOrder);
  const [dragged, setDragged] = useState<ControlKey | null>(null);
  const [dropTarget, setDropTarget] = useState<{ key: ControlKey; after: boolean } | null>(null);
  const [preview, setPreview] = useState<{ key: ControlKey; left: number; top: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const panel = useRef<HTMLElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const draggedKey = useRef<ControlKey | null>(null);
  const draggedGroup = useRef<"common" | "advanced" | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const previewId = useId();

  useEffect(() => {
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(order)); } catch { /* Controls still work without preference storage. */ }
  }, [order]);
  useEffect(() => {
    const dismiss = hideSample;
    const scroll = () => setPreview(null);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    window.addEventListener("keydown", escape);
    window.addEventListener("resize", dismiss);
    const element = panel.current;
    element?.addEventListener("scroll", scroll);
    return () => {
      dismiss();
      window.removeEventListener("keydown", escape);
      window.removeEventListener("resize", dismiss);
      element?.removeEventListener("scroll", scroll);
    };
  }, []);

  useLayoutEffect(() => {
    if (!preview || !popover.current) return;
    fitSamplePair(popover.current);
    const rect = popover.current.getBoundingClientRect();
    const top = Math.max(12, Math.min(preview.top, window.innerHeight - rect.height - 12));
    const left = Math.max(12, Math.min(preview.left, window.innerWidth - rect.width - 12));
    if (top !== preview.top || left !== preview.left) setPreview({ ...preview, top, left });
  }, [preview]);

  function hideSample() { clearTimeout(hoverTimer.current); hoverTimer.current = undefined; setPreview(null); }
  function showSample(key: ControlKey, element: HTMLElement, delay = 200) {
    hideSample();
    if (draggedKey.current) return;
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = undefined;
      if (!element.isConnected || (!element.matches(":hover") && !element.contains(document.activeElement))) return;
      const rect = element.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
      const width = Math.min(638, window.innerWidth - 24);
      const left = rect.left >= width + 24 ? rect.left - width - 12 : Math.min(rect.right + 12, window.innerWidth - width - 12);
      setPreview({ key, left: Math.max(12, left),
        top: Math.max(12, Math.min(rect.top - 40, window.innerHeight - 405)) });
    }, delay);
  }
  function groupFor(key: ControlKey): "common" | "advanced" {
    return COMMON_CONTROL_KEYS.has(key) ? "common" : "advanced";
  }
  function commitOrder(next: ControlKey[], key: ControlKey, group: "common" | "advanced") {
    setOrder(next);
    const visibleGroup = next.filter((item) => (!allowedKeys || allowedKeys.includes(item)) && groupFor(item) === group);
    setAnnouncement(`${CONTROLS.find(([id]) => id === key)![1]} moved to position ${visibleGroup.indexOf(key) + 1} of ${visibleGroup.length} ${group} controls.`);
  }
  function stopDragging() {
    draggedKey.current = null;
    draggedGroup.current = null;
    setDragged(null);
    setDropTarget(null);
  }
  const control = preview && CONTROLS.find(([key]) => key === preview.key);
  const visibleOrder = order.filter((key) => !allowedKeys || allowedKeys.includes(key));
  const commonOrder = visibleOrder.filter((key) => COMMON_CONTROL_KEYS.has(key));
  const advancedOrder = visibleOrder.filter((key) => !COMMON_CONTROL_KEYS.has(key));
  const changed = visibleOrder.filter((key) => targets[key] !== baseline[key]).length;

  function renderControls(groupOrder: ControlKey[], group: "common" | "advanced") {
    return <div className="sliders" data-control-group={group} onDragOver={(event) => {
      if (!draggedKey.current || draggedGroup.current !== group) return;
      event.preventDefault();
      const rect = panel.current!.getBoundingClientRect();
      if (event.clientY > rect.bottom - 45) panel.current!.scrollTop += 12;
      if (event.clientY < rect.top + 70) panel.current!.scrollTop -= 12;
    }}>
      {groupOrder.map((key, index) => {
        const [, label] = CONTROLS.find(([id]) => id === key)!;
        const drop = dropTarget?.key === key;
        return <div key={key} data-control={key}
          className={`slider-control${targets[key] !== baseline[key] ? " changed" : ""}${dragged === key ? " dragging" : ""}${drop ? dropTarget.after ? " drop-after" : " drop-before" : ""}`}
          onMouseEnter={(event) => showSample(key, event.currentTarget)} onMouseLeave={hideSample}
          onMouseMove={(event) => { if (!hoverTimer.current && preview?.key !== key) showSample(key, event.currentTarget); }}
          onFocus={(event) => { if (!(event.target as HTMLElement).closest(".slider-drag-handle")) showSample(key, event.currentTarget, 0); }}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) hideSample(); }}
          onDragOver={(event) => {
            if (!draggedKey.current || draggedGroup.current !== group || draggedKey.current === key) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            const rect = event.currentTarget.getBoundingClientRect();
            setDropTarget({ key, after: event.clientY > rect.top + rect.height / 2 });
          }}
          onDrop={(event) => {
            const source = draggedKey.current;
            if (!source) return;
            event.preventDefault();
            if (draggedGroup.current !== group) { stopDragging(); return; }
            if (source !== key) {
              const next = order.filter((id) => id !== source);
              const rect = event.currentTarget.getBoundingClientRect();
              next.splice(next.indexOf(key) + (event.clientY > rect.top + rect.height / 2 ? 1 : 0), 0, source);
              commitOrder(next, source, group);
            }
            stopDragging();
          }}>
          <button className="slider-drag-handle" draggable aria-label={`Reorder ${label}`}
            title="Drag to reorder within this group. Keyboard: Alt + Up or Down."
            onDragStart={(event) => {
              hideSample();
              draggedKey.current = key;
              draggedGroup.current = group;
              setDragged(key);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", key);
              event.dataTransfer.setDragImage(event.currentTarget.parentElement!, 16, 16);
            }} onDragEnd={stopDragging}
            onKeyDown={(event) => {
              if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
              event.preventDefault();
              const destination = index + (event.key === "ArrowUp" ? -1 : 1);
              if (destination < 0 || destination >= groupOrder.length) return;
              const next = [...order];
              const from = order.indexOf(key), to = order.indexOf(groupOrder[destination]);
              [next[from], next[to]] = [next[to], next[from]];
              commitOrder(next, key, group);
            }}><GripVertical size={13} /></button>
          <WeightControl label={label} value={targets[key]}
            valueLabel={isInheritedControl(key) ? inheritedValueLabel(targets[key]) : undefined}
            onReset={isInheritedControl(key) && targets[key] !== 0 ? () => onChange({ ...targets, [key]: 0 }) : undefined}
            onSetStrength={controlStrengthOffset(key, "slight") === undefined ? undefined : (direction, strength) => {
              const offset = controlStrengthOffset(key, strength);
              if (offset === undefined) return;
              const reference = parentTargets?.[key] ?? (isInheritedControl(key) ? 0 : DEFAULT_WEIGHTS[key]);
              onChange({ ...targets, [key]: reference + direction * offset });
            }}
            description={preview?.key === key ? previewId : undefined}
            onSample={(element) => showSample(key, element.closest<HTMLElement>(".slider-control")!, 0)}
            onChange={(value) => onChange({ ...targets, [key]: value })} />
          {key === "lighting_directionality" && <label className="lighting-direction">Shared direction
            <select aria-label="Form-shading light direction" value={targets.lighting_direction ?? 0}
              onChange={(event) => onChange({ ...targets, lighting_direction: Number(event.target.value) })}>
              {LIGHTING_DIRECTIONS.map((direction, value) => <option key={direction} value={value}>{direction}</option>)}
            </select><small>Used when directional shading is increased.</small>
          </label>}
        </div>;
      })}
    </div>;
  }
  return <aside className="sliders-panel" aria-label="Drawing and scene controls" ref={panel}>
    <div className="sliders-panel-heading">
      <div><span className="eyebrow">{allowedKeys ? surfaceLabel : "DRAWING & SCENE"}</span><small>{changed ? `${changed} adjusted` : `${visibleOrder.length} controls`}</small></div>
      <button className="quiet" aria-label="Reset weights to their starting values" title="Reset weights to their starting values" onClick={() => onChange({ ...baseline })}>
        <RotateCcw size={12} /> Reset
      </button>
    </div>
    <p className="sliders-hint">±1 weight unit per click · {allowedKeys ? "Optional controls at 0 inherit" : "Outline hierarchy 0 inherits"} · Reorder within a group · Hover for samples</p>
    <section className="slider-control-group common-control-group" aria-labelledby="common-controls-heading">
      <h3 id="common-controls-heading">Common controls</h3>
      {renderControls(commonOrder, "common")}
    </section>
    <details className="slider-control-group advanced-control-group">
      <summary><span>Advanced</span><small>{advancedOrder.length} controls</small></summary>
      {renderControls(advancedOrder, "advanced")}
    </details>
    <div className="sr-only" role="status">{announcement}</div>
    {preview && control && createPortal(<div ref={popover} id={previewId} className="property-sample-popover" role="tooltip" data-control={preview.key}
      style={{ left: preview.left, top: preview.top }}>
      <span className="eyebrow">VISUAL SAMPLE</span>
      <h3>{control[1]}</h3><p>{controlDescription(preview.key, control[3])}</p>
      <div className={`property-sample-pair${preview.key === "wall_faces" ? " wall-face-sample-pair" : ""}`}>
        <figure><figcaption>LESS</figcaption><Sample property={preview.key} more={false} /></figure>
        <figure><figcaption>MORE</figcaption><Sample property={preview.key} more /></figure>
      </div>
      <small>{preview.key === "wall_faces" ? "Your supplied wall comparison" : ["svg_style", "gradient_colors"].includes(preview.key) ? "Schematic example" : isInheritedControl(preview.key) ? "Illustrative art sample" : "Example from the original studio"} · Your scene stays intact</small>
    </div>, document.body)}
  </aside>;
}
