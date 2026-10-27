import { useState } from "react";
import { Modal } from "./App";
import { SCENE_SAMPLES, SCENE_SAMPLE_PRICING, sceneSampleCostLabel } from "../shared/scene-samples";
import "./scene-samples.css";

const urls = import.meta.glob("../../resources/references/scene_samples/*.png", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
export function SceneSamplePicker({ initialIds, sceneTitle, onChoose, onCancel }: {
  initialIds: string[]; sceneTitle: string; onChoose: (ids: string[]) => void; onCancel: () => void;
}) {
  const [selected, setSelected] = useState(initialIds);
  const [preview, setPreview] = useState<string | null>(null);
  const previewSample = SCENE_SAMPLES.find((sample) => sample.id === preview);
  return <Modal title="Choose scene samples" wide onClose={onCancel}>
    <div className="scene-sample-picker">
      <p>Which examples should guide <strong>{sceneTitle || "this new scene"}</strong>? Choose any of the seven, or continue without samples for a baseline.</p>
      <p className="field-help">Start with one relevant scene example; add a detail reference when useful. Samples guide drawing style while your art rules stay in control. Every image is losslessly optimized at its original resolution.</p>
      <div className="scene-sample-toolbar"><button type="button" onClick={() => setSelected([])}>No samples</button><button type="button" onClick={() => setSelected(SCENE_SAMPLES.map((sample) => sample.id))}>Select all seven</button><span>{selected.length} selected</span></div>
      <div className="scene-sample-grid">
        {SCENE_SAMPLES.map((sample) => <article key={sample.id} className={`scene-sample-card ${selected.includes(sample.id) ? "selected" : ""}`}>
          <button type="button" className="scene-sample-preview" aria-label={`Preview sample ${sample.number}: ${sample.title}`} onClick={() => setPreview(sample.id)}><img src={urls[`../../resources/references/scene_samples/${sample.file}`]} alt={sample.title} /></button>
          <label className="scene-sample-choice"><input type="checkbox" checked={selected.includes(sample.id)} onChange={(event) => setSelected((old) => event.target.checked ? [...old, sample.id] : old.filter((id) => id !== sample.id))} /><strong>{sample.number}. {sample.title}</strong></label>
          {sample.id === "scene-sample-4" && <span className="scene-sample-suggestion">Suggested starting point for medieval scenes</span>}
          <p>{sample.use}</p><p className="field-help">{sample.caution}</p>
          <div className="scene-sample-price">Est. +{sceneSampleCostLabel([sample.id])} / drawing</div>
          <small>{sample.width} × {sample.height} · {Math.round(sample.bytes / 1000)} KB PNG</small>
        </article>)}
      </div>
      <details className="scene-sample-estimate-details"><summary>How these estimates work</summary>
        <p>Planning ranges based on image sizes and saved app usage, not measured charges for these samples. {SCENE_SAMPLE_PRICING.model}: ${SCENE_SAMPLE_PRICING.imageInputPerMillionUsd} per million image-input tokens; pricing checked {SCENE_SAMPLE_PRICING.checked}. <a href={SCENE_SAMPLE_PRICING.source} target="_blank" rel="noreferrer">Pricing source</a>.</p>
        <p>These estimates cover only the added reference images. The base drawing, text processing, reviews and retries cost extra. Compression saves file space, not image tokens. Caching may reduce actual charges. Selected samples are sent again for later refinements on this branch; a retry reuses the saved selection.</p>
      </details>
      <div className="scene-sample-footer"><div role="status" aria-live="polite"><strong>{selected.length} samples · est. +{sceneSampleCostLabel(selected)} per drawing</strong><small>Additional reference input only · USD · not a price guarantee</small></div><div className="row"><button type="button" onClick={onCancel}>Back</button><button type="button" className="primary" onClick={() => onChoose(selected)}>{selected.length ? `Generate with ${selected.length} sample${selected.length === 1 ? "" : "s"}` : "Generate without samples"}</button></div></div>
    </div>
    {previewSample && <Modal title={`Sample ${previewSample.number}: ${previewSample.title}`} wide onClose={() => setPreview(null)}><img className="scene-sample-full" src={urls[`../../resources/references/scene_samples/${previewSample.file}`]} alt={previewSample.title} /><p>{previewSample.use}</p><p className="field-help">{previewSample.caution}</p><div className="modal-actions"><button type="button" onClick={() => setPreview(null)}>Back to samples</button></div></Modal>}
  </Modal>;
}
