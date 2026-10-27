import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { DEFAULT_APPEARANCE, normalizeAppearance, type AppearanceSettings } from "../shared/appearance";
import { useStudio } from "./App";

export function AppearancePanel() {
  const { snapshot, run } = useStudio();
  const appearance = normalizeAppearance(snapshot.settings.appearance);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  async function update(patch: Partial<AppearanceSettings>) {
    setSaving(true);
    setFailed(false);
    try { setFailed(await run("saveAppearance", { ...appearance, ...patch }) !== true); }
    finally { setSaving(false); }
  }
  return <div className="appearance-panel">
    <fieldset disabled={saving} aria-label="Workspace appearance">
      <label>Spacing<select aria-label="Interface spacing" value={appearance.density}
        onChange={(event) => void update({ density: event.target.value as AppearanceSettings["density"] })}>
        <option value="compact">Compact</option><option value="comfortable">Comfortable</option>
      </select></label>
      <label>Guidance<select aria-label="Interface guidance" value={appearance.guidance}
        onChange={(event) => void update({ guidance: event.target.value as AppearanceSettings["guidance"] })}>
        <option value="minimal">On demand</option><option value="expanded">Expanded</option>
      </select></label>
      <label>Navigation<select aria-label="Sidebar style" value={appearance.sidebar}
        onChange={(event) => void update({ sidebar: event.target.value as AppearanceSettings["sidebar"] })}>
        <option value="labels">Icons & labels</option><option value="icons">Icons only</option>
      </select></label>
      <label>Gallery cards<select aria-label="Gallery card size" value={appearance.gallerySize}
        onChange={(event) => void update({ gallerySize: event.target.value as AppearanceSettings["gallerySize"] })}>
        <option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option>
      </select></label>
      <label>Text size<select aria-label="Interface text size" value={appearance.textSize}
        onChange={(event) => void update({ textSize: event.target.value as AppearanceSettings["textSize"] })}>
        <option value="standard">Standard</option><option value="large">Larger</option>
      </select></label>
    </fieldset>
    <div className="appearance-footer"><span role="status">{saving ? "Saving…" : failed ? "Couldn’t save. Try again." : "Saved automatically"}</span>
      <button className="quiet" disabled={saving || JSON.stringify(appearance) === JSON.stringify(DEFAULT_APPEARANCE)}
        onClick={() => void update(DEFAULT_APPEARANCE)}><RotateCcw size={13} />Reset appearance</button>
    </div>
  </div>;
}
