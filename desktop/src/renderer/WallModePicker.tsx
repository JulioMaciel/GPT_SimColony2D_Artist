import { useId } from "react";
import { WALL_MODES, type WallMode } from "../shared/wall-target";

export function WallModePicker({ value, onChange, disabled, unavailableReason }: {
  value: WallMode | ""; onChange: (mode: WallMode | "") => void; disabled: boolean;
  unavailableReason?: string;
}) {
  const name = useId(), helpId = useId();
  return <fieldset className="wall-mode-picker" disabled={disabled} aria-describedby={helpId}>
    <legend>Wall proportions <span>Experimental</span></legend>
    <p className="field-help" id={helpId}>{unavailableReason || "Choose the balance between the top cap and both side faces."}</p>
    <div className="wall-mode-options">
      <label className={!value ? "selected" : ""}>
        <input type="radio" name={name} aria-label="Existing wall behavior" checked={!value} onChange={() => onChange("")} />
        <span className="wall-mode-copy"><b>Existing wall behavior</b><small>Keep the current proportions</small></span>
      </label>
      {WALL_MODES.map((mode) => {
      const face = 32 / (mode.ratio + 2), cap = face * mode.ratio;
      return <label key={mode.id} className={value === mode.id ? "selected" : ""}>
        <input type="radio" name={name} aria-label={mode.label} checked={value === mode.id} onChange={() => onChange(mode.id)} />
        <span className="wall-mode-copy"><b>{mode.label}</b><small>{mode.proportion}</small></span>
        <svg viewBox="0 0 120 80" aria-hidden="true">
          <rect x="12" y="8" width={face} height="64" className="wall-face-left" />
          <rect x={12 + face} y="8" width={cap} height="64" className="wall-cap" />
          <rect x={12 + face + cap} y="8" width={face} height="64" className="wall-face-right" />
          <rect x="60" y="24" width="52" height={face} className="wall-face-left" />
          <rect x="60" y={24 + face} width="52" height={cap} className="wall-cap" />
          <rect x="60" y={24 + face + cap} width="52" height={face} className="wall-face-right" />
        </svg>
      </label>;
    })}</div>
    <p className="field-help">All three experiments keep both opposite faces visible. Diagrams show proportions.</p>
    {value && !unavailableReason && <p className="field-help">Height sets the cap and faces together. Exposure adjusts how clearly both side faces show.</p>}
  </fieldset>;
}
