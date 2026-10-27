import { Help } from "./Help";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CREATURE_CHOICE_CONTROLS, CREATURE_CONTROLS, CREATURE_WEIGHTS, isCreatureChoice } from "../shared/creatures";
import type { Weights } from "../shared/types";
import { WeightControl } from "./WeightControl";
import { controlDescription } from "../shared/control-semantics";
import { inheritedValueLabel, isDirectionParameter } from "../shared/direction-parameters";
import { ParameterSample } from "./ParameterSample";
import { fitSamplePair } from "./sample-layout";
import { CREATURE_FEATURES, isCreatureFeature } from "../shared/creature-features";
import { CreatureFeatureSample } from "./CreatureFeatureSample";
import { CreatureEyeTreatmentSamples, CreatureStyleSample, type CreatureStyleProperty } from "./CreatureStyleSample";
import { creatureSampleCropStyle } from "./sample-crops";
import bottomRoundnessLow from "../../resources/references/creature_property_samples/bottom_roundness_sample_low.png";
import bottomRoundnessMid from "../../resources/references/creature_property_samples/bottom_roundness_sample_mid.png";
import bottomRoundnessHigh from "../../resources/references/creature_property_samples/bottom_roundness_sample_high.png";
import waistPositionNone from "../../resources/references/creature_property_samples/waist_position_art_none.png";
import waistPositionLow from "../../resources/references/creature_property_samples/waist_position_art_low.png";
import waistPositionHigh from "../../resources/references/creature_property_samples/waist_position_art_high.png";

type ControlKey = (typeof CREATURE_CONTROLS)[number][0];
const samples = import.meta.glob<string>(
  "../../resources/references/creature_property_samples/*_comparison.png",
  { eager: true, query: "?url", import: "default" },
);

function WaistPositionSamples() {
  const samples = [
    ["0 · NONE", waistPositionNone, "No waist or belt"],
    ["LOW", waistPositionLow, "Low waist position"],
    ["HIGH", waistPositionHigh, "High waist position"],
  ] as const;
  return <div className="property-sample-pair creature-feature-samples waist-position-samples">
    {samples.map(([label, src, alt]) => <figure key={label}>
      <figcaption>{label}</figcaption>
      <div className="property-sample-image"><img src={src} alt={alt} draggable={false} /></div>
    </figure>)}
  </div>;
}

function BottomRoundnessSamples() {
  return <div className="property-sample-pair creature-feature-samples bottom-roundness-samples">
    {([[1, "LOW", bottomRoundnessLow], [50, "MID", bottomRoundnessMid], [100, "HIGH", bottomRoundnessHigh]] as const).map(([value, label, src]) =>
      <figure key={value}>
        <figcaption>{value} · {label}</figcaption>
        <div className="property-sample-image"><img src={src} alt={`${label.toLowerCase()} bottom roundness creature sample`} draggable={false} /></div>
      </figure>)}
  </div>;
}

function Sample({ property, more }: { property: ControlKey; more: boolean }) {
  if (property === "svg_style" || property === "head_size" || property === "body_height") {
    const label = CREATURE_CONTROLS.find(([key]) => key === property)![1];
    return <div className={`property-sample-image comparison creature-art-sample${more ? " more" : ""}`}>
      <img src={samples[`../../resources/references/creature_property_samples/${property}_art_comparison.png`]}
        style={creatureSampleCropStyle(property, more)}
        alt={`${more ? "More" : "Less"} ${label.toLowerCase()} creature sample`} draggable={false} />
    </div>;
  }
  if (isCreatureChoice(property)) return <CreatureEyeTreatmentSamples />;
  if (["expression_intensity", "facial_angularity", "covering_structure", "natural_markings", "creature_wear", "line_cleanliness", "matte_transitions"].includes(property))
    return <CreatureStyleSample property={property as Exclude<CreatureStyleProperty, "eye_treatment">} more={more} />;
  if (isDirectionParameter(property)) return <ParameterSample property={property} more={more} creature />;
  const label = CREATURE_CONTROLS.find(([key]) => key === property)![1];
  return <div className={`property-sample-image comparison${more ? " more" : ""}`}>
    <img src={samples[`../../resources/references/creature_property_samples/${property}_comparison.png`]}
      style={creatureSampleCropStyle(property, more)}
      alt={`${more ? "Maximum" : "Minimum"} ${label.toLowerCase()} creature sample`} draggable={false} />
  </div>;
}

export function CreatureControls({ baseline, targets, onChange, onPromote, busy }: {
  baseline: Weights;
  targets: Weights;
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

  function updateControl(key: ControlKey, value: number) {
    const next = { ...targets, [key]: value };
    if (key === "waist_position") delete next._legacy_waist_definition;
    onChange(next);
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
  function renderControl([key, label]: (typeof CREATURE_CONTROLS)[number]) {
      const feature = isCreatureFeature(key);
      const bottomRoundness = key === "bottom_roundness";
      const choice = isCreatureChoice(key) ? CREATURE_CHOICE_CONTROLS.find((item) => item.key === key) : undefined;
      const base = baseline[key] ?? CREATURE_WEIGHTS[key];
      const inputId = `${id}-${key}`;
      const description = preview?.key === key ? tooltipId : undefined;
      return <div className={`creature-slider${targets[key] !== base ? " changed" : ""}`} key={key} data-control={key}
        onMouseEnter={(event) => { if (focusFrame.current === undefined) showSample(key, event.currentTarget); }}
        onMouseLeave={(event) => {
          if (focusFrame.current === undefined && !event.currentTarget.contains(document.activeElement)) hideSample();
        }}
        onMouseMove={(event) => { if (!timer.current && focusFrame.current === undefined && preview?.key !== key) showSample(key, event.currentTarget); }}
        onFocus={(event) => focusSample(key, event.currentTarget)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) hideSample(); }}>
        {choice ? <label className="creature-choice-control" htmlFor={inputId}>{label}
          <select id={inputId} aria-describedby={description} value={targets[key] ?? choice.default}
            onChange={(event) => updateControl(key, Number(event.target.value))}>
            {choice.options.map((option, index) => <option key={option} value={index}>{option}</option>)}
          </select>
        </label> : <WeightControl label={label} value={targets[key] ?? base}
          valueLabel={bottomRoundness ? (targets[key] ?? base) === 0 ? "Current / inherit" : `${targets[key] ?? base} · ${(targets[key] ?? base) === 1 ? "Low" : (targets[key] ?? base) === 50 ? "Mid" : (targets[key] ?? base) === 100 ? "High" : "Roundness"}` : key === "waist_position" && Number.isFinite(targets._legacy_waist_definition)
            ? `${targets[key] ?? base} · Legacy`
            : feature && (targets[key] ?? base) === 0 ? "0 · None" : key === "waist_position" ? `${targets[key] ?? base} · ${(targets[key] ?? base) <= 1 ? "Low" : (targets[key] ?? base) >= 100 ? "High" : "Position"}` : isDirectionParameter(key) ? inheritedValueLabel(targets[key] ?? base) : undefined}
          maximum={bottomRoundness || key === "waist_position" || key === "body_height" || key === "head_size" ? 100 : undefined}
          minimum={feature || key === "body_height" || key === "head_size" ? 0 : undefined}
          resetLabel={feature && !bottomRoundness ? `Set ${label} to None` : undefined}
          onReset={(feature || isDirectionParameter(key)) && (targets[key] ?? base) !== 0 ? () => updateControl(key, 0) : undefined}
          description={description}
          onSample={(element) => showSample(key, element.closest<HTMLElement>(".creature-slider")!, 0)}
          onChange={(value) => updateControl(key, value)} />}
        {bottomRoundness && <div className="creature-shape-presets" role="group" aria-label="Bottom roundness presets">
          {([[1, "Low"], [50, "Mid"], [100, "High"]] as const).map(([value, name]) =>
            <button type="button" key={value} aria-pressed={(targets[key] ?? base) === value}
              aria-label={`Set Bottom roundness to ${name.toLowerCase()} (${value})`}
              onClick={() => updateControl(key, value)}>{name} · {value}</button>)}
        </div>}
      </div>;
  }
  return <aside className="sliders-panel creature-sliders" aria-label="Creature style controls">
    <div className="panel-heading"><span className="eyebrow">DRAWING LANGUAGE</span><h2>Creature style</h2>
      <Help summary="About creature controls"><p>Style controls and per-art feature trials. Three directions, no arms or legs.</p></Help></div>
    <Help summary="Control shortcuts"><p className="sliders-hint">±1 per click · Shift-click: ±5 · Hover or focus for samples</p></Help>
    {CREATURE_CONTROLS.filter(([key]) => !isCreatureFeature(key)).map(renderControl)}
    <section className="creature-feature-trials" aria-label="Per-art creature features">
      <span className="eyebrow">PER-ART EXPERIMENTS</span><h3>Creature features</h3>
      <Help summary="About feature trials"><p>Saved with this artwork and its versions. These values stay local until you export them.</p>
      <p><b>Most features: 0 = none · 1 = very subtle</b><br />Higher values make them more prominent. Waist position uses 0 = no waist or belt; 1–100 moves a visible waist from low to high.</p>
      <p>Bottom roundness uses 0 = Current / inherit, 1 = low, 50 = mid and 100 = high. It changes the lower curve while head size and body height stay fixed.</p></Help>
      {CREATURE_CONTROLS.filter(([key]) => isCreatureFeature(key)).map(renderControl)}
      <div className="creature-feature-export">
        <small>Export all {CREATURE_FEATURES.length} values shown above, including zeros, to the global creature guide and defaults for future artwork.</small>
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
      <h3>{control[1]}</h3><p>{isCreatureFeature(preview.key) ? control[3] : controlDescription(preview.key, control[3], "creatures")}</p>
      {preview.key === "bottom_roundness" ? <BottomRoundnessSamples /> : preview.key === "waist_position" ? <WaistPositionSamples /> : isCreatureFeature(preview.key) ? <div className="property-sample-pair creature-feature-samples">
        {([0, 1, 6] as const).map((level) => <figure key={level}>
          <figcaption>{level === 0 ? "0 · NONE" : level === 1 ? "1 · VERY SUBTLE" : "6 · DEFINED"}</figcaption>
          <CreatureFeatureSample feature={preview.key as (typeof CREATURE_FEATURES)[number]["key"]} level={level} />
        </figure>)}
      </div> : isCreatureChoice(preview.key) ? <CreatureEyeTreatmentSamples /> : <div className="property-sample-pair">
        <figure><figcaption>MIN · LESS</figcaption><Sample property={preview.key} more={false} /></figure>
        <figure><figcaption>MAX · MORE</figcaption><Sample property={preview.key} more /></figure>
      </div>}
      <small>{preview.key === "bottom_roundness" ? "Painted low / mid / high samples · Only the lower curve changes; proportions stay independent" : preview.key === "waist_position" ? "Painted no-waist / low / high samples · Body shape stays fixed" : "Painted front-view samples · Creature sheets keep all three directions"}</small>
    </div>, document.body)}
  </aside>;
}
