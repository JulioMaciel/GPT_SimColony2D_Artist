import { useId } from "react";
import { Info, Minus, Plus, RotateCcw } from "lucide-react";
import { adjustWeight, WEIGHT_STEP } from "../shared/art";
import { CONTROL_STRENGTH_LEVELS, type ControlStrengthLevel } from "../shared/control-semantics";

export function WeightControl({ label, value, description, valueLabel, minimum, resetLabel, onReset, onChange, onSample, onSetStrength }: {
  label: string;
  value: number;
  description?: string;
  valueLabel?: string;
  minimum?: number;
  resetLabel?: string;
  onReset?: () => void;
  onChange: (value: number) => void;
  onSample: (element: HTMLElement) => void;
  onSetStrength?: (direction: -1 | 1, strength: ControlStrengthLevel) => void;
}) {
  const id = useId();
  const change = (direction: -1 | 1) => onChange(Math.max(minimum ?? -Infinity, adjustWeight(value, direction)));
  return <div className="weight-control" role="group" aria-label={`${label} weight`} aria-describedby={description}>
    <button type="button" className="weight-step" aria-label={`Decrease ${label} by ${WEIGHT_STEP} weight unit`}
      aria-describedby={description} disabled={minimum !== undefined && value <= minimum} onClick={() => change(-1)}>
      <Minus size={13} />
    </button>
    <div className="weight-readout">
      <button type="button" id={id} className="weight-sample-trigger" aria-label={`${label} samples`}
        aria-describedby={description} onClick={(event) => onSample(event.currentTarget)}>
        <span>{label}</span><Info size={10} />
      </button>
      <output className="weight-value" aria-label={`${label} weight value`} aria-live="polite" aria-atomic="true">
        {onReset ? <button type="button" className="weight-inherit" aria-label={resetLabel || `Use Current / inherit for ${label}`}
          title={resetLabel || "Use Current / inherit"} onClick={onReset}>{valueLabel ?? value}<RotateCcw size={10} /></button> : valueLabel ?? value}
      </output>
    </div>
    <button type="button" className="weight-step" aria-label={`Increase ${label} by ${WEIGHT_STEP} weight unit`}
      aria-describedby={description} onClick={() => change(1)}>
      <Plus size={13} />
    </button>
    {onSetStrength && <details className="weight-strength-shortcuts">
      <summary aria-label={`Open ${label} strength shortcuts`}>Strength</summary>
      <div className="weight-strength-menu">
        <small>Provisional instruction bands, not measured image percentages. Relative to the Parent or documented base style.</small>
        {([-1, 1] as const).map((direction) => <div key={direction} className="weight-strength-side" role="group"
          aria-label={`${label} ${direction < 0 ? "less" : "more"} strength shortcuts`}>
          <span>{direction < 0 ? "Less" : "More"}</span>
          {CONTROL_STRENGTH_LEVELS.map((strength) => <button type="button" key={strength}
            aria-label={`Set ${label} to a ${strength} ${direction < 0 ? "decrease" : "increase"} from the Parent or documented base style`}
            onClick={(event) => {
              onSetStrength(direction, strength);
              const details = event.currentTarget.closest("details");
              if (details) details.open = false;
            }}>{strength}</button>)}
        </div>)}
      </div>
    </details>}
  </div>;
}
