import { Help } from "./Help";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { GripVertical } from "lucide-react";
import { CONTROLS } from "../shared/art";
import type { Weights } from "../shared/types";
import { WeightControl } from "./WeightControl";
import { controlDescription } from "../shared/control-semantics";
import { inheritedValueLabel, isDirectionParameter, isInheritedControl, LIGHTING_DIRECTIONS } from "../shared/direction-parameters";
import { ParameterSample } from "./ParameterSample";
import { fitSamplePair } from "./sample-layout";
import { sampleCropStyle, type SampleCrop } from "./sample-crops";

const ORDER_KEY = "stronghold.direction-control-order";
const controlKeys = CONTROLS.map(([key]) => key);
const wallControlKeys = new Set(["wall_height", "wall_faces"]);
type ControlKey = (typeof controlKeys)[number];
const sampleUrls = import.meta.glob<string>(
  "../../resources/references/property_samples/*.png",
  { eager: true, query: "?url", import: "default" },
);
const sampleUrl = (name: string) =>
  sampleUrls[`../../resources/references/property_samples/${name}.png`];
const drawingSampleCrops: Partial<Record<ControlKey, SampleCrop>> = {
  foliage: { zoom: 1.16, focusY: 0.4 },
  hardware: { zoom: 1.2, focusX: 0.52, focusY: 0.46 },
  material_contrast: { zoom: 1.08, focusY: 0.48 },
  ornament: { zoom: 1.14, focusY: 0.56 },
  outline_hierarchy: { zoom: 1.08 },
  prop_variation: { zoom: 1.12 },
  shadow_softness: { zoom: 1.12, focusY: 0.57 },
  svg_style: { zoom: 1.06 },
  tile_pattern: { zoom: 1.12, focusY: 0.54 },
  wear: { zoom: 1.1, focusY: 0.55 },
  gradient_colors: { zoom: 1.05 },
};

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

function Sample({ property, more }: { property: ControlKey; more: boolean }) {
  if (isDirectionParameter(property)) return <ParameterSample property={property} more={more} />;
  const separate = sampleUrl(`${property}_${more ? "with" : "without"}`);
  const illustratedPair = property === "svg_style" || property === "gradient_colors"
    ? sampleUrl(`${property}_art_comparison`)
    : undefined;
  const comparison = separate ? undefined : illustratedPair || sampleUrl(`${property}_comparison`);
  const crop = drawingSampleCrops[property];
  return <div className={`property-sample-image${separate ? "" : " comparison"}${more ? " more" : ""}`}>
    <img src={separate || comparison}
      style={sampleCropStyle(crop, { columns: separate ? 1 : 2, column: !separate && more ? 1 : 0 })}
      alt={`${more ? "More" : "Less"} ${CONTROLS.find(([key]) => key === property)![1]}`} draggable={false} />
  </div>;
}

export function DirectionSliders({ baseline, targets, onChange, allowedKeys, wallControls, surfaceLabel = "TERRAIN SURFACE" }: {
  allowedKeys?: string[];
  wallControls?: ReactNode;
  surfaceLabel?: string;
  baseline: Weights;
  targets: Weights;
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
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const previewId = useId();
  const wallsHeadingId = useId();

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
  function commitOrder(next: ControlKey[], key: ControlKey) {
    setOrder(next);
    const visibleControls = next.filter((item) => (!allowedKeys || allowedKeys.includes(item)) && wallControlKeys.has(item) === wallControlKeys.has(key));
    setAnnouncement(`${CONTROLS.find(([id]) => id === key)![1]} moved to position ${visibleControls.indexOf(key) + 1} of ${visibleControls.length} controls.`);
  }
  function stopDragging() {
    draggedKey.current = null;
    setDragged(null);
    setDropTarget(null);
  }
  const control = preview && CONTROLS.find(([key]) => key === preview.key);
  const visibleOrder = order.filter((key) => !allowedKeys || allowedKeys.includes(key));
  const drawingOrder = visibleOrder.filter((key) => !wallControlKeys.has(key));
  const wallOrder = visibleOrder.filter((key) => wallControlKeys.has(key));
  const changed = visibleOrder.filter((key) => targets[key] !== baseline[key]).length;

  function renderControls(keys: ControlKey[]) {
    return <div className="sliders" onDragOver={(event) => {
      if (!draggedKey.current || !keys.includes(draggedKey.current)) return;
      event.preventDefault();
      const rect = panel.current!.getBoundingClientRect();
      if (event.clientY > rect.bottom - 45) panel.current!.scrollTop += 12;
      if (event.clientY < rect.top + 70) panel.current!.scrollTop -= 12;
    }}>
      {keys.map((key, index) => {
        const [, label] = CONTROLS.find(([id]) => id === key)!;
        const drop = dropTarget?.key === key;
        return <div key={key} data-control={key}
          className={`slider-control${targets[key] !== baseline[key] ? " changed" : ""}${dragged === key ? " dragging" : ""}${drop ? dropTarget.after ? " drop-after" : " drop-before" : ""}`}
          onMouseEnter={(event) => showSample(key, event.currentTarget)} onMouseLeave={hideSample}
          onMouseMove={(event) => { if (!hoverTimer.current && preview?.key !== key) showSample(key, event.currentTarget); }}
          onFocus={(event) => { if (!(event.target as HTMLElement).closest(".slider-drag-handle")) showSample(key, event.currentTarget, 0); }}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) hideSample(); }}
          onDragOver={(event) => {
            if (!draggedKey.current || !keys.includes(draggedKey.current) || draggedKey.current === key) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            const rect = event.currentTarget.getBoundingClientRect();
            setDropTarget({ key, after: event.clientY > rect.top + rect.height / 2 });
          }}
          onDrop={(event) => {
            const source = draggedKey.current;
            if (!source || !keys.includes(source)) return;
            event.preventDefault();
            if (source !== key) {
              const next = order.filter((id) => id !== source);
              const rect = event.currentTarget.getBoundingClientRect();
              next.splice(next.indexOf(key) + (event.clientY > rect.top + rect.height / 2 ? 1 : 0), 0, source);
              commitOrder(next, source);
            }
            stopDragging();
          }}>
          <button className="slider-drag-handle" draggable aria-label={`Reorder ${label}`}
            title="Drag to reorder controls. Keyboard: Alt + Up or Down."
            onDragStart={(event) => {
              hideSample();
              draggedKey.current = key;
              setDragged(key);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", key);
              event.dataTransfer.setDragImage(event.currentTarget.parentElement!, 16, 16);
            }} onDragEnd={stopDragging}
            onKeyDown={(event) => {
              if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
              event.preventDefault();
              const destination = index + (event.key === "ArrowUp" ? -1 : 1);
              if (destination < 0 || destination >= keys.length) return;
              const next = [...order];
              const from = order.indexOf(key), to = order.indexOf(keys[destination]);
              [next[from], next[to]] = [next[to], next[from]];
              commitOrder(next, key);
            }}><GripVertical size={13} /></button>
          <WeightControl label={label} value={targets[key]}
            valueLabel={isInheritedControl(key) ? inheritedValueLabel(targets[key]) : undefined}
            onReset={isInheritedControl(key) && targets[key] !== 0 ? () => onChange({ ...targets, [key]: 0 }) : undefined}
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
    </div>
    <Help summary="Control shortcuts"><p className="sliders-hint">±1 per click · Shift-click: ±5 · {allowedKeys ? "Optional controls at 0 inherit" : "Outline hierarchy 0 inherits"} · Reorder controls · Hover for samples</p></Help>
    {renderControls(drawingOrder)}
    {wallOrder.length > 0 && <section className="wall-controls-section" aria-labelledby={wallsHeadingId}>
      <h3 id={wallsHeadingId}>Walls</h3>
      <p className="wall-controls-intro">Height, side faces and cap proportions.</p>
      {renderControls(wallOrder)}
      {wallControls}
    </section>}
    <div className="sr-only" role="status">{announcement}</div>
    {preview && control && createPortal(<div ref={popover} id={previewId} className="property-sample-popover" role="tooltip" data-control={preview.key}
      style={{ left: preview.left, top: preview.top }}>
      <span className="eyebrow">VISUAL SAMPLE</span>
      <h3>{control[1]}</h3><p>{controlDescription(preview.key, control[3])}</p>
      {preview.key === "ornament" && <p>Plain functional construction is the default for doors, chests and furniture. More trim is a deliberate adjustment; working fittings remain.</p>}
      <div className={`property-sample-pair${preview.key === "wall_faces" ? " wall-face-sample-pair" : ""}`}>
        <figure><figcaption>LESS</figcaption><Sample property={preview.key} more={false} /></figure>
        <figure><figcaption>MORE</figcaption><Sample property={preview.key} more /></figure>
      </div>
      <small>{preview.key === "wall_faces" ? "Your supplied wall comparison" : isInheritedControl(preview.key) ? "Painted visual sample" : "Painted studio sample"} · Your scene stays intact</small>
    </div>, document.body)}
  </aside>;
}
