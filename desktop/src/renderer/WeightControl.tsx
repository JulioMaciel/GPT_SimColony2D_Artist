import { useId } from "react";
import { Info, Minus, Plus, RotateCcw } from "lucide-react";
import { adjustWeight, WEIGHT_STEP } from "../shared/art";

export function WeightControl({ label, value, description, valueLabel, minimum, maximum, resetLabel, onReset, onChange, onSample }: {
  label: string;
  value: number;
  description?: string;
  valueLabel?: string;
  minimum?: number;
  maximum?: number;
  resetLabel?: string;
  onReset?: () => void;
  onChange: (value: number) => void;
  onSample: (element: HTMLElement) => void;
}) {
  const id = useId();
  const change = (direction: -1 | 1, shiftKey: boolean) =>
    onChange(Math.max(minimum ?? -Infinity, Math.min(maximum ?? Infinity, adjustWeight(value, direction, shiftKey ? 5 : WEIGHT_STEP))));
  return <div className="weight-control" role="group" aria-label={`${label} weight`} aria-describedby={description}>
    <button type="button" className="weight-step" aria-label={`Decrease ${label} by ${WEIGHT_STEP} weight unit`}
      title="Decrease by 1 · Shift-click to decrease by 5"
      aria-describedby={description} disabled={minimum !== undefined && value <= minimum} onClick={(event) => change(-1, event.shiftKey)}>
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
      title="Increase by 1 · Shift-click to increase by 5" disabled={maximum !== undefined && value >= maximum}
      aria-describedby={description} onClick={(event) => change(1, event.shiftKey)}>
      <Plus size={13} />
    </button>
  </div>;
}
