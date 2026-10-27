import { Help } from "./Help";
import { useEffect, useRef, useState } from "react";
import { Check, LockKeyhole, Plus, RotateCcw, Search, Settings2, Shuffle, Sparkles, Trash2, UnlockKeyhole } from "lucide-react";
import { Modal, useStudio } from "./App";
import { CREATURE_FORMATS, creatureBrief, creatureName, type CreatureDesign, type CreatureInput, type StudioModule } from "../shared/creatures";
import { CREATURE_POOL_KEYS, SCENE_FORMATS, defaultRandomOptions, pickSceneOption, randomSceneBrief, resolveRandomCreature, validateRandomOptions, type CreaturePoolKey, type RandomOption } from "../shared/random-options";
import "./random-studio.css";

const poolNames: Record<CreaturePoolKey, string> = { families: "Families", genders: "Genders", pawn: "Pawn races", wild: "Wild species", monster: "Monster archetypes", professions: "Professions" };
type Pin = "kind" | "species" | "gender" | "profession";

export function RandomStudio({ module, preset, onClose, onCreated, edit = false }: {
  module: StudioModule; preset?: CreatureInput; onClose: () => void; onCreated: (id: string) => void; edit?: boolean;
}) {
  const { snapshot, run, notify } = useStudio();
  const [options, setOptions] = useState(() => snapshot.settings.randomOptions || defaultRandomOptions());
  const [saved, setSaved] = useState(() => JSON.stringify(options));
  const [tab, setTab] = useState(edit ? "options" : "preview");
  const [group, setGroup] = useState<CreaturePoolKey>("families");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState("");
  const [focusId, setFocusId] = useState("");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusId) return;
    const input = list.current?.querySelector<HTMLInputElement>(`[data-option-id="${focusId}"] input[type="text"]`);
    input?.focus(); input?.select();
    setFocusId("");
  }, [focusId]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [removed, setRemoved] = useState<{ group: CreaturePoolKey; row: RandomOption; index: number } | null>(null);
  const [pins, setPins] = useState<Partial<Record<Pin, boolean>>>({ kind: !!preset?.kind, species: !!preset?.species, gender: !!preset?.gender, profession: !!preset?.profession });
  const [scenePinned, setScenePinned] = useState(false);
  const [settingId, setSettingId] = useState(() => pickSceneOption(snapshot.library, options.scenes).id);
  const [creature, setCreature] = useState<CreatureInput>(() => {
    try { return resolveRandomCreature(preset || {}, options.creatures); } catch { return preset || {}; }
  });
  const creatures = module === "creatures", scope = creatures ? options.creatures : options.scenes;
  const dirty = JSON.stringify(options) !== saved;
  const rows = creatures ? options.creatures[group] : options.scenes.options;
  const visibleRows = rows.filter((row) => row.id === editingId || `${row.name} ${row.description}`.toLowerCase().includes(query.toLowerCase()));
  const fixed = creatures && (group === "families" || group === "genders");
  const selected = options.scenes.options.find((row) => row.id === settingId && row.enabled);
  let design: CreatureDesign | undefined, previewError = "";
  try {
    validateRandomOptions(options);
    if (creatures) {
      if (!creature.kind || !creature.species || !creature.gender || creature.kind === "pawn" && !creature.profession) throw Error("Roll a combination to preview it.");
      if (!options.creatures.families.some((row) => row.id === creature.kind && row.enabled) || !options.creatures[creature.kind].some((row) => row.id === creature.species && row.enabled) || !options.creatures.genders.some((row) => row.id === creature.gender && row.enabled) || creature.kind === "pawn" && !options.creatures.professions.some((row) => row.id === creature.profession && row.enabled)) throw Error("A preview choice was disabled or removed. Roll again to use the updated pool.");
      design = resolveRandomCreature(creature, options.creatures);
    } else if (!selected) throw Error("The preview setting was disabled or removed. Roll again to use the updated pool.");
  } catch (cause) { previewError = (cause as Error).message; }

  function changeRows(next: RandomOption[]) {
    setOptions((old) => creatures ? { ...old, creatures: { ...old.creatures, [group]: next } } : { ...old, scenes: { ...old.scenes, options: next } });
    setError("");
  }
  function patchRow(id: string, patch: Partial<RandomOption>) { changeRows(rows.map((row) => row.id === id ? { ...row, ...patch } : row)); }
  function patchDefaults(patch: { aspect?: string; notes?: string }) {
    setOptions((old) => creatures ? { ...old, creatures: { ...old.creatures, ...patch } } : { ...old, scenes: { ...old.scenes, ...patch } });
  }
  function roll(only?: Pin) {
    try {
      validateRandomOptions(options);
      if (!creatures) { if (!scenePinned) setSettingId(pickSceneOption(snapshot.library, options.scenes).id); }
      else {
        const keep: CreatureInput = {};
        for (const key of ["kind", "species", "gender", "profession"] as const)
          if (creature[key] && (only ? key !== only : pins[key])) (keep as Record<string, unknown>)[key] = creature[key];
        if (only === "kind") { delete keep.species; delete keep.profession; }
        // A pinned species belongs to its family. Keep the two together.
        if (keep.species) keep.kind = creature.kind;
        if (keep.profession) keep.kind = "pawn";
        if (keep.kind !== "pawn") delete keep.profession;
        if (keep.kind && !options.creatures.families.some((row) => row.id === keep.kind && row.enabled)) throw Error("Unpin the disabled family before rolling.");
        for (const [key, pool] of [["species", keep.kind ? options.creatures[keep.kind] : []], ["gender", options.creatures.genders], ["profession", options.creatures.professions]] as const)
          if (keep[key] && !pool.some((row) => row.id === keep[key] && row.enabled)) throw Error(`Unpin the disabled ${key} before rolling.`);
        setCreature(resolveRandomCreature(keep, options.creatures));
      }
      setError("");
    } catch (cause) { setError((cause as Error).message); }
  }
  async function save() {
    try {
      const next = validateRandomOptions(options);
      setSaving(true);
      const ok = await run("saveRandomOptions", next);
      if (!ok) { setError("Options could not be saved. Your edits are still here; try again."); return false; }
      setOptions(next); setSaved(JSON.stringify(next)); setError("");
      return true;
    } catch (cause) { setError((cause as Error).message); return false; }
    finally { setSaving(false); }
  }
  function close() { if (saving) return; if (dirty) setClosing(true); else onClose(); }
  async function draw() {
    if (previewError || saving || snapshot.busy) return;
    if (dirty && !await save()) return;
    setSaving(true);
    try {
      const id = creatures
        ? await run("createCreature", { kind: creature.kind, species: creature.species, gender: creature.gender, profession: creature.kind === "pawn" ? creature.profession : undefined, aspect: scope.aspect, notes: scope.notes, random: true })
        : await run("createScene", { title: "", brief: scope.notes, tags: [], aspect: scope.aspect, random: true, settingId });
      if (id) onCreated(id);
    } finally { setSaving(false); }
  }
  function choose(key: Pin, value: string) {
    setCreature((old) => ({ ...old, [key]: value,
      ...(key === "kind" ? { species: undefined, profession: undefined } : {}) }));
    setPins((old) => ({ ...old, [key]: true, ...(key === "species" || key === "profession" ? { kind: true } : {}), ...(key === "kind" ? { species: false, profession: false } : {}) }));
  }
  function choice(key: Pin, label: string, choices: RandomOption[], disabled = false) {
    return <div className="random-choice" key={key}>
      <label>{label}<select aria-label={`Preview ${label.toLowerCase()}`} value={creature[key] || ""} disabled={disabled} onChange={(event) => choose(key, event.target.value)}>
        <option value="" disabled>{disabled ? "Not used for this family" : "Roll to choose"}</option>
        {choices.filter((row) => row.enabled).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></label>
      <button className={pins[key] ? "active" : ""} aria-label={`${pins[key] ? "Unpin" : "Pin"} ${label.toLowerCase()}`} aria-pressed={!!pins[key]} disabled={disabled} onClick={() => setPins((old) => ({ ...old, [key]: !old[key], ...((key === "species" || key === "profession") && !old[key] ? { kind: true } : {}), ...(key === "kind" && old[key] ? { species: false, profession: false } : {}) }))}>{pins[key] ? <LockKeyhole size={15} /> : <UnlockKeyhole size={15} />}</button>
      <button aria-label={`Reroll ${label.toLowerCase()}`} disabled={disabled || !!pins[key]} onClick={() => roll(key)}><Shuffle size={15} /></button>
    </div>;
  }
  return <Modal title={creatures ? "Random creature" : "Random scene"} wide onClose={close}>
    <div className="random-studio">
      <Help summary="About random previews"><p className="muted">Shape the possibilities, then choose what to draw. Previewing and rolling use no API requests.</p></Help>
      <div className="random-topbar"><div className="tabs" aria-label="Randomizer views">
        <button className={tab === "preview" ? "active" : ""} onClick={() => { setTab("preview"); setError(""); }}><Shuffle size={15} />Preview & draw</button>
        <button className={tab === "options" ? "active" : ""} onClick={() => setTab("options")}><Settings2 size={15} />Edit option lists</button>
      </div><span className={dirty ? "random-unsaved" : "muted"}>{dirty ? "Unsaved changes" : "Saved to this computer"}</span></div>
      {tab === "preview" ? <>
        <div className="random-preview-grid"><section className="random-candidate">
          <span className="eyebrow">YOUR NEXT {creatures ? "CREATURE" : "SCENE"}</span>
          <h3>{creatures ? design ? `${creatureName(design)} · ${design.gender}` : "Build a combination" : selected?.name || "Choose a setting"}</h3>
          {creatures ? <>
            {choice("kind", "Family", options.creatures.families)}
            {choice("species", "Species / archetype", creature.kind ? options.creatures[creature.kind] : [], !creature.kind)}
            {choice("gender", "Gender", options.creatures.genders)}
            {choice("profession", "Profession", options.creatures.professions, creature.kind !== "pawn")}
          </> : <div className="random-choice"><label>Setting<select aria-label="Preview setting" value={settingId} onChange={(event) => { setSettingId(event.target.value); setScenePinned(true); }}>{options.scenes.options.filter((row) => row.enabled).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><button className={scenePinned ? "active" : ""} aria-label={`${scenePinned ? "Unpin" : "Pin"} setting`} aria-pressed={scenePinned} onClick={() => setScenePinned(!scenePinned)}>{scenePinned ? <LockKeyhole size={15} /> : <UnlockKeyhole size={15} />}</button></div>}
          <button className="full-width" onClick={() => roll()} disabled={saving || (!creatures && scenePinned) || (creatures && pins.kind && pins.species && pins.gender && (creature.kind !== "pawn" || pins.profession)) || false}><Shuffle size={15} />Roll unpinned choices</button>
          <Help summary="Pinning choices"><p className="field-help">Choosing a value pins it. Pinned choices stay fixed while you roll the others.</p></Help>
        </section><section className="random-output">
          <span className="eyebrow">OUTPUT & DIRECTION</span>
          <label>Default output size<select aria-label="Random output size" value={scope.aspect} onChange={(event) => patchDefaults({ aspect: event.target.value })}>{(creatures ? CREATURE_FORMATS : SCENE_FORMATS).map((format) => <option key={format} value={format}>{format.replace("x", " × ")}{format === "768x512" ? " · compact" : ""}</option>)}</select></label>
          <label>Default design notes<textarea aria-label="Random design notes" rows={4} maxLength={4000} value={scope.notes} onChange={(event) => patchDefaults({ notes: event.target.value })} placeholder="Palette, materials, mood, features to include…" /></label>
          <Help summary="Remembered choices"><p className="field-help">Size and notes are remembered for this module. Creature professions apply to humanoid pawns; other families keep their natural or archetype clothing.</p></Help>
        </section></div>
        <details className="random-brief" open><summary>Drawing brief</summary><p>{previewError || (creatures ? design && [creatureBrief(design), scope.notes].filter(Boolean).join("\n") : selected && randomSceneBrief(selected, scope.notes))}</p></details>
      </> : <>
        {creatures && <div className="random-groups" aria-label="Creature option lists">{CREATURE_POOL_KEYS.map((key) => <button className={group === key ? "active" : ""} key={key} onClick={() => { setGroup(key); setQuery(""); setEditingId(""); setResetting(false); }}>{poolNames[key]}<small>{options.creatures[key].filter((row) => row.enabled).length}/{options.creatures[key].length}</small></button>)}</div>}
        <div className="random-pool-toolbar"><div><h3>{creatures ? poolNames[group] : "Scene settings"}</h3><span className="muted">{rows.filter((row) => row.enabled).length} of {rows.length} enabled · Frequency 2 is twice as likely as 1.</span></div><label className="search-field"><Search size={15} /><input aria-label="Search random options" placeholder="Search options" value={query} onChange={(event) => { setQuery(event.target.value); setEditingId(""); }} /></label></div>
        {!creatures && <label className="random-selection">Selection method<select aria-label="Scene selection method" value={options.scenes.selection} onChange={(event) => setOptions((old) => ({ ...old, scenes: { ...old.scenes, selection: event.target.value as "balanced" | "weighted" } }))}><option value="balanced">Favor settings with fewer saved drawings</option><option value="weighted">Use frequency only</option></select><span className="field-help">Balancing multiplies each frequency by 1 ÷ (1 + saved drawings). Failed requests and empty scenes do not count.</span></label>}
        <div className="random-bulk"><button onClick={() => changeRows(rows.map((row) => ({ ...row, enabled: true })))}>Enable all</button><button onClick={() => changeRows(rows.map((row) => ({ ...row, enabled: false })))}>Disable all</button><span className="field-help">Disable an option to keep it available for later.</span></div>
        <div className="random-list-head"><span>Include</span><span>Option / description</span><span>Frequency</span><span /></div>
        <div className="random-option-list" ref={list}>{visibleRows.map((row) => <article className={`random-option-row ${row.enabled ? "" : "excluded"}`} key={row.id} data-option-id={row.id} onFocus={() => setEditingId(row.id)}>
          <input type="checkbox" aria-label={`Include ${row.name}`} checked={row.enabled} onChange={(event) => patchRow(row.id, { enabled: event.target.checked })} />
          <div><input type="text" aria-label={`Option name ${row.id}`} value={row.name} maxLength={120} disabled={fixed} onChange={(event) => patchRow(row.id, { name: event.target.value })} />
            {!fixed && <details><summary>{row.description ? "Edit description" : "Add description"}{row.inspiration ? ` · ${row.inspiration}` : ""}</summary><textarea aria-label={`Description ${row.id}`} rows={3} maxLength={4000} value={row.description} placeholder="Describe the architecture, identity, materials or clothing…" onChange={(event) => patchRow(row.id, { description: event.target.value })} />{!creatures && <label>Inspiration (optional)<input aria-label={`Inspiration ${row.id}`} value={row.inspiration || ""} maxLength={120} onChange={(event) => patchRow(row.id, { inspiration: event.target.value })} /></label>}</details>}
          </div>
          <input aria-label={`Frequency ${row.id}`} type="number" min={1} max={100} step={1} value={row.weight} onChange={(event) => patchRow(row.id, { weight: event.target.value === "" ? 0 : Number(event.target.value) })} />
          {!fixed && <button className="icon-button" aria-label={`Remove ${row.name}`} onClick={() => { setRemoved({ group, row, index: rows.indexOf(row) }); changeRows(rows.filter((item) => item.id !== row.id)); }}><Trash2 size={15} /></button>}
        </article>)}{!visibleRows.length && <p className="muted random-no-results">No matching options.</p>}</div>
        <div className="random-pool-actions">{!fixed && <button disabled={rows.length >= 300} onClick={() => { const row = { id: `custom-${crypto.randomUUID()}`, name: `New option ${rows.length + 1}`, description: "", enabled: true, weight: 1 }; changeRows([...rows, row]); setQuery(""); setEditingId(row.id); setFocusId(row.id); }}><Plus size={15} />Add option</button>}<button onClick={() => setResetting(!resetting)}><RotateCcw size={15} />Restore this list</button>
          {removed && (!creatures || removed.group === group) && <button onClick={() => { const next = [...rows]; next.splice(removed.index, 0, removed.row); changeRows(next); setRemoved(null); setQuery(""); }}>Undo remove</button>}</div>
        {resetting && <div className="random-notice"><span>Replace this list with the built-in options? Your other lists and saved artwork stay as they are.</span><button onClick={() => { const defaults = defaultRandomOptions(); changeRows(creatures ? defaults.creatures[group] : defaults.scenes.options); setResetting(false); setQuery(""); setRemoved(null); }}>Restore list</button><button onClick={() => setResetting(false)}>Keep edits</button></div>}
        <Help summary="About custom options"><p className="field-help">Custom descriptions become part of the drawing brief. Existing artwork keeps the identity and brief it was created with. Changes apply to future creations on this computer.</p></Help>
      </>}
      {(error || previewError && tab === "preview") && <p role="alert" className="error-text">{error || previewError}</p>}
      {closing && <div className="random-notice"><span>You have unsaved changes.</span><button disabled={saving} onClick={onClose}>Discard changes</button><button disabled={saving} onClick={async () => { if (await save()) onClose(); }}>Save & close</button><button onClick={() => setClosing(false)}>Keep editing</button></div>}
      <div className="modal-actions random-footer"><span className="field-help">{creatures ? "N / E / S · transparent sheet" : "Uses your scene art guide"} · Drawing makes an API request.</span><button onClick={close} disabled={saving}>Close</button><button onClick={async () => { if (await save()) notify("Randomizer options saved."); }} disabled={saving || !dirty}><Check size={15} />Save options</button>{tab === "preview" && <button className="primary" disabled={saving || !!snapshot.busy || !!previewError} onClick={() => void draw()}><Sparkles size={15} />{saving ? "Preparing…" : "Draw this preview"}</button>}</div>
    </div>
  </Modal>;
}
