import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CREATURE_CHOICE_CONTROLS, CREATURE_CONTROLS, CREATURE_WEIGHTS, isCreatureChoice } from "../shared/creatures";
import type { Weights } from "../shared/types";
import { WeightControl } from "./WeightControl";
import { controlDescription, controlStrengthOffset } from "../shared/control-semantics";
import { inheritedValueLabel, isDirectionParameter } from "../shared/direction-parameters";
import { ParameterSample } from "./ParameterSample";
import { fitSamplePair } from "./sample-layout";
import { CREATURE_FEATURES, isCreatureFeature } from "../shared/creature-features";
import { CreatureFeatureSample } from "./CreatureFeatureSample";
import { CreatureEyeTreatmentSamples, CreatureStyleSample, type CreatureStyleProperty } from "./CreatureStyleSample";

type ControlKey = (typeof CREATURE_CONTROLS)[number][0];
const samples = import.meta.glob<string>(
  "../../resources/references/creature_property_samples/*_comparison.png",
  { eager: true, query: "?url", import: "default" },
);

function Sample({ property, more }: { property: ControlKey; more: boolean }) {
  if (isCreatureChoice(property)) return <CreatureEyeTreatmentSamples />;
  if (["head_body_ratio", "expression_intensity", "facial_angularity", "covering_structure", "natural_markings", "creature_wear", "line_cleanliness", "matte_transitions"].includes(property))
    return <CreatureStyleSample property={property as Exclude<CreatureStyleProperty, "eye_treatment">} more={more} />;
  if (isDirectionParameter(property)) return <ParameterSample property={property} more={more} creature />;
  const label = CREATURE_CONTROLS.find(([key]) => key === property)![1];
  return <div className={`property-sample-image comparison${more ? " more" : ""}`}>
    <img src={samples[`../../resources/references/creature_property_samples/${property}_comparison.png`]}
      alt={`${more ? "Maximum" : "Minimum"} ${label.toLowerCase()} creature sample`} draggable={false} />
  </div>;
}

export function CreatureControls({ baseline, targets, onChange, onPromote, busy, parentTargets }: {
  baseline: Weights;
  targets: Weights;
  parentTargets?: Weights;
  onChange: (weights: Weights) => void;
  onPromote: () => Promise<void>;
  busy: boolean;
}) {
  const [exporting, setExporting] = useState(false);
  const [preview, setPreview] = useState<{ key: ControlKey; left: number; top: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const focusFrame = useRef<number | undefined>(undefined);
  const popover = useRef<HTMLDivElement>(null);
  const id = useId();
  const tooltipId = `${id}-sample`;

  function clearPending() {
    clearTimeout(timer.current); timer.current = undefined;
    if (focusFrame.current !== undefined) cancelAnimationFrame(focusFrame.current);
    focusFrame.current = undefined;
  }
  function hideSample() { clearPending(); setPreview(null); }
  function showSample(key: ControlKey, element: HTMLElement, delay = 200) {
    clearPending();
    timer.current = setTimeout(() => {
      timer.current = undefined;
      if (!element.isConnected || (!element.matches(":hover") && !element.contains(document.activeElement))) return;
      // Focus and hover can scroll a control into view before this timer runs.
      const rect = element.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
      const width = Math.min(638, window.innerWidth - 24);
      const left = rect.left >= width + 24 ? rect.left - width - 12
        : Math.min(rect.right + 12, window.innerWidth - width - 12);
      setPreview({ key, left: Math.max(12, left),
        top: Math.max(12, Math.min(rect.top - 40, window.innerHeight - 405)) });
    }, delay);
  }
  function focusSample(key: ControlKey, element: HTMLElement) {
    clearPending();
    // Let the browser reveal a keyboard-focused control before placing its tip.
    focusFrame.current = requestAnimationFrame(() => {
      focusFrame.current = requestAnimationFrame(() => {
        focusFrame.current = undefined;
        if (element.contains(document.activeElement)) showSample(key, element, 0);
      });
    });
  }

  useEffect(() => {
    const dismiss = () => { clearPending(); setPreview(null); };
    // Dismiss visible samples; a pending hover/focus validates its current target
    // after automatic scrolling, instead of losing the new control's preview.
    const scroll = () => setPreview(null);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    window.addEventListener("keydown", escape);
    window.addEventListener("resize", dismiss);
    // Capture nested panel scrolling as well as page scrolling.
    window.addEventListener("scroll", scroll, true);
    return () => {
      clearPending();
      window.removeEventListener("keydown", escape);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", scroll, true);
    };
  }, []);

  useLayoutEffect(() => {
    const element = popover.current;
    if (!preview || !element) return;
    fitSamplePair(element);
    const rect = element.getBoundingClientRect();
    const top = Math.max(12, Math.min(preview.top, window.innerHeight - rect.height - 12));
    const left = Math.max(12, Math.min(preview.left, window.innerWidth - rect.width - 12));
    if (top !== preview.top || left !== preview.left) setPreview({ ...preview, top, left });
  }, [preview]);

  const control = preview && CREATURE_CONTROLS.find(([key]) => key === preview.key);
  function renderControl([key, label,, meaning]: (typeof CREATURE_CONTROLS)[number]) {
      const feature = isCreatureFeature(key);
      const choice = isCreatureChoice(key) ? CREATURE_CHOICE_CONTROLS.find((item) => item.key === key) : undefined;
      const base = baseline[key] ?? CREATURE_WEIGHTS[key];
      const inputId = `${id}-${key}`, helpId = `${inputId}-help`;
      const description = `${helpId}${preview?.key === key ? ` ${tooltipId}` : ""}`;
      return <div className={`creature-slider${targets[key] !== base ? " changed" : ""}`} key={key} data-control={key}
        onMouseEnter={(event) => showSample(key, event.currentTarget)} onMouseLeave={hideSample}
        onMouseMove={(event) => { if (!timer.current && focusFrame.current === undefined && preview?.key !== key) showSample(key, event.currentTarget); }}
        onFocus={(event) => focusSample(key, event.currentTarget)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) hideSample(); }}>
        {choice ? <label className="creature-choice-control" htmlFor={inputId}>{label}
          <select id={inputId} aria-describedby={description} value={targets[key] ?? choice.default}
            onChange={(event) => onChange({ ...targets, [key]: Number(event.target.value) })}>
            {choice.options.map((option, index) => <option key={option} value={index}>{option}</option>)}
          </select>
        </label> : <WeightControl label={label} value={targets[key] ?? base}
          valueLabel={feature && (targets[key] ?? base) === 0 ? "0 · None" : isDirectionParameter(key) ? inheritedValueLabel(targets[key] ?? base) : undefined}
          minimum={feature ? 0 : undefined}
          resetLabel={feature ? `Set ${label} to None` : undefined}
          onReset={(feature || isDirectionParameter(key)) && (targets[key] ?? base) !== 0 ? () => onChange({ ...targets, [key]: 0 }) : undefined}
          onSetStrength={!feature && controlStrengthOffset(key, "slight") !== undefined ? (direction, strength) => {
            const offset = controlStrengthOffset(key, strength);
            if (offset === undefined) return;
            const reference = parentTargets?.[key] ?? (isDirectionParameter(key) ? 0 : CREATURE_WEIGHTS[key]);
            onChange({ ...targets, [key]: reference + direction * offset });
          } : undefined}
          description={description}
          onSample={(element) => showSample(key, element.closest<HTMLElement>(".creature-slider")!, 0)}
          onChange={(value) => onChange({ ...targets, [key]: value })} />}
        <small id={helpId}>{feature ? meaning : controlDescription(key, meaning)}</small>
      </div>;
  }
  return <aside className="sliders-panel creature-sliders" aria-label="Creature style controls">
    <div className="panel-heading"><span className="eyebrow">DRAWING LANGUAGE</span><h2>Creature style</h2>
      <p>Style controls and per-art feature trials. Three directions, no arms or legs.</p></div>
    <p className="sliders-hint">±1 weight unit per click · Hover or focus for samples</p>
    {CREATURE_CONTROLS.filter(([key]) => !isCreatureFeature(key)).map(renderControl)}
    <section className="creature-feature-trials" aria-label="Per-art creature features">
      <span className="eyebrow">PER-ART EXPERIMENTS</span><h3>Creature features</h3>
      <p>Saved with this artwork and its versions. These values stay local until you export them.</p>
      <p><b>0 = none · 1 = very subtle</b><br />Higher values make the feature more prominent and defined.</p>
      {CREATURE_CONTROLS.filter(([key]) => isCreatureFeature(key)).map(renderControl)}
      <div className="creature-feature-export">
        <small>Export all nine values shown above, including zeros, to the global creature guide and defaults for future artwork.</small>
        <button disabled={busy || exporting} onClick={async () => {
          setExporting(true);
          try { await onPromote(); } finally { setExporting(false); }
        }}>{exporting ? "Exporting features…" : "Export features to global Art Direction"}</button>
      </div>
    </section>
    {preview && control && createPortal(<div ref={popover} id={tooltipId}
      className="property-sample-popover creature-sample-popover" role="tooltip" data-control={preview.key}
      style={{ left: preview.left, top: preview.top }}>
      <span className="eyebrow">CREATURE VISUAL SAMPLE</span>
      <h3>{control[1]}</h3><p>{isCreatureFeature(preview.key) ? control[3] : controlDescription(preview.key, control[3])}</p>
      {isCreatureFeature(preview.key) ? <div className="property-sample-pair creature-feature-samples">
        {([0, 1, 6] as const).map((level) => <figure key={level}>
          <figcaption>{level === 0 ? "0 · NONE" : level === 1 ? "1 · VERY SUBTLE" : "6 · DEFINED"}</figcaption>
          <CreatureFeatureSample feature={preview.key as (typeof CREATURE_FEATURES)[number]["key"]} level={level} />
        </figure>)}
      </div> : isCreatureChoice(preview.key) ? <CreatureEyeTreatmentSamples /> : <div className="property-sample-pair">
        <figure><figcaption>MIN · LESS</figcaption><Sample property={preview.key} more={false} /></figure>
        <figure><figcaption>MAX · MORE</figcaption><Sample property={preview.key} more /></figure>
      </div>}
      <small>Illustrative front view · Creature sheets keep all three directions</small>
    </div>, document.body)}
  </aside>;
}
