import { useState } from "react";
import { ArrowUpRight, Check, Dna, Layers, Plus, Search, Shuffle, Sparkles, UserRound } from "lucide-react";
import { CREATURE_FORMATS, EQUIPMENT_SLOTS, creatureName, isCreature, type CreatureInput, type CreatureKind } from "../shared/creatures";
import type { Revision, Scene } from "../shared/types";
import { defaultRandomOptions, resolveRandomCreature } from "../shared/random-options";
import { Modal, useStudio } from "./App";
import referenceUrl from "../../resources/references/character-style-sheet.png";
import monsterReferenceUrl from "../../resources/references/monsters/monster-undead-woodland.png";

export function NewCreature({ onClose, onCreated, preset }: { onClose: () => void; onCreated: (id: string) => void; preset?: CreatureInput }) {
  const { run, snapshot, notify } = useStudio();
  const [form, setForm] = useState<CreatureInput>({ kind: "pawn", aspect: CREATURE_FORMATS[0], ...preset });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<CreatureInput>) => setForm((old) => ({ ...old, ...patch }));
  const options = (snapshot.settings.randomOptions || defaultRandomOptions()).creatures;
  const roster = options[form.kind || "pawn"], monster = form.kind === "monster";
  const speciesLabel = monster ? "archetype" : form.kind === "wild" ? "species" : "race";
  return <Modal title={monster ? "Create a monster" : "Create a creature"} wide onClose={onClose}>
    <form onSubmit={async (event) => {
      event.preventDefault(); setSaving(true);
      const id = await run("createCreature", { ...form, random: true });
      setSaving(false); if (id) onCreated(id);
    }}>
      <div className="creature-contract"><Dna size={20} /><span><b>One adult. Three directions. No arms or legs.</b><small>North · back / East · right profile / South · front</small></span></div>
      <div className="form-grid">
        <label>Creature family<select aria-label="Creature family" value={form.kind || ""} onChange={(e) => set({ kind: e.target.value as CreatureKind || undefined, species: undefined, profession: undefined })}>
          <option value="">Any family</option><option value="pawn">Humanoid pawn</option><option value="wild">Wild creature</option><option value="monster">Monster</option>
        </select></label>
        <label>Adult gender<select aria-label="Creature gender" value={form.gender || ""} onChange={(e) => set({ gender: e.target.value as "male" | "female" || undefined })}>
          <option value="">Random male / female</option><option value="male">Male</option><option value="female">Female</option>
        </select></label>
        <label>{monster ? "Monster archetype" : form.kind === "wild" ? "Species" : "Race"}<select aria-label="Creature species" disabled={!form.kind} value={form.species || ""} onChange={(e) => set({ species: e.target.value || undefined })}>
          <option value="">Random {speciesLabel}</option>{roster.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Profession / class<select aria-label="Creature profession" disabled={form.kind !== "pawn"} value={form.profession || ""} onChange={(e) => set({ profession: e.target.value || undefined })}>
          <option value="">{monster ? "Archetype clothing / natural features" : form.kind === "wild" ? "Natural wild creature" : "Random profession"}</option>
          {options.professions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select></label>
      </div>
      <label>Creature name (optional)<input aria-label="Creature name" maxLength={200} value={form.title || ""} onChange={(e) => set({ title: e.target.value })} placeholder="Name automatically from your combination" /></label>
      <label>Design notes<textarea aria-label="Creature design notes" rows={3} value={form.notes || ""} onChange={(e) => set({ notes: e.target.value })} placeholder={monster ? "Horns, mask, decay, bark, palette, distinctive features, clothing…" : "Hair, coat, palette, distinctive features, clothing…"} /></label>
      {monster && <p className="field-help">Monsters share the creature art guide and style controls. Concept samples suggest identity and materials; the final drawing keeps a clear compact silhouette and restrained detail. Clothing comes from the archetype and your notes.</p>}
      <div className="form-grid"><label>Saved sheet size<select aria-label="Creature sheet size" value={form.aspect} onChange={(e) => set({ aspect: e.target.value })}>
        <option value="768x512">Compact · 768 × 512 (256 px per view)</option><option value="1536x1024">Large · 1536 × 1024 (512 px per view)</option>
      </select></label><p className="field-help">Initial sizes for evaluation. Generation uses the provider's landscape canvas; compact sheets are resized when saved. One drawing request.</p></div>
      <p className="field-help">Empty choices are randomized. No biome selection. Clothing and body variants become separate assets after you choose a drawing.</p>
      <div className="modal-actions"><button type="button" onClick={() => { try { const d = resolveRandomCreature(form, options); set({ kind: d.kind, species: d.species, gender: d.gender, profession: d.profession || undefined }); } catch (error) { notify((error as Error).message); } }}><Shuffle size={15} />Fill random choices</button><button type="button" onClick={onClose}>Cancel</button><button className="primary" disabled={saving || !!snapshot.busy}><Sparkles size={15} />{monster ? "Draw this monster" : "Draw this creature"}</button></div>
    </form>
  </Modal>;
}

export function CreatureGallery({ onOpen, onNew, onRandom }: { onOpen: (id: string) => void; onNew: (preset?: CreatureInput) => void; onRandom: (preset?: CreatureInput) => void }) {
  const { snapshot } = useStudio();
  const catalog = (snapshot.settings.randomOptions || defaultRandomOptions()).creatures;
  const roster = (kind: CreatureKind) => catalog[kind].map((row) => [row.id, row.name, row.description] as const);
  const PAWN_RACES = roster("pawn"), WILD_CREATURES = roster("wild"), MONSTERS = roster("monster"), PROFESSIONS = catalog.professions;
  const [query, setQuery] = useState(""), [tab, setTab] = useState("library"), [filter, setFilter] = useState("all");
  const all = snapshot.library.scenes.filter(isCreature);
  const monster = filter === "monster", family = ["pawn", "wild", "monster"].includes(filter) ? filter as CreatureKind : undefined;
  const familyCount = family ? all.filter((scene) => scene.creature?.kind === family).length : all.length;
  const preset = family ? { kind: family } : undefined;
  const rosters = [["Pawn races", PAWN_RACES, "pawn"], ["Wild creatures", WILD_CREATURES, "wild"], ["Monsters", MONSTERS, "monster"]] as const;
  const visibleRosters = rosters.filter(([, , kind]) => !family || family === kind);
  const rosterCount = visibleRosters.reduce((sum, [, roster]) => sum + roster.length, 0);
  const scenes = [...all].reverse().filter((s) => `${s.title} ${s.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase()) && (filter === "all" || filter === "kept" && s.accepted_revision_id || filter === s.creature?.kind || filter === "assets" && s.creature?.asset !== "outfitted"));
  return <div className="page creature-page">
    <div className="page-heading"><div><span className="eyebrow">{monster ? "CREATURES / MONSTERS" : "THE CREATURE ATELIER"}</span><h1>{monster ? "Monster library" : "Creature library"}<span className="heading-dot">.</span></h1><p>{monster ? "Undead, infernal and woodland identities in the shared creature style." : "Build a cast, find its style, then separate the layers."}</p></div><div className="row"><button disabled={!!snapshot.busy} onClick={() => onRandom(preset)}><Shuffle size={16} />{monster ? "Random monster" : "Random creature"}</button><button className="primary" onClick={() => onNew(preset)}><Plus size={16} />{monster ? "New monster" : "New creature"}</button></div></div>
    <div className="creature-intro"><div><Dna size={27} /><h2>{monster ? "Monsters, in the same drawing language." : "A whole world of small silhouettes."}</h2><p>{monster ? `${MONSTERS.length} monster archetypes · Shared creature guide & controls` : `${PAWN_RACES.length} pawn races · ${WILD_CREATURES.length} wild creatures · ${MONSTERS.length} monsters · ${PROFESSIONS.length} professions`}</p><div className="creature-direction-key"><span><b>N</b>Back</span><span><b>E</b>Right profile</span><span><b>S</b>Front</span></div><small>{monster ? "Concept samples guide identity; clear silhouettes lead the final art." : "Adults only · Male & female · No arms or legs · No weapons"}</small></div><img src={monster ? monsterReferenceUrl : referenceUrl} alt={monster ? "Loose monster concept samples for identity and materials" : "Master character reference with compact limb-free fantasy silhouettes"} /></div>
    <div className="tabs creature-filters" aria-label="Creature families">{[["all", "All"], ["pawn", "Pawns"], ["wild", "Wild"], ["monster", "Monsters"], ["assets", "Body & clothing"], ["kept", "Kept"]].map(([key, label]) => <button key={key} className={filter === key ? "active" : ""} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}</div>
    <div className="gallery-controls"><div className="tabs"><button className={tab === "library" ? "active" : ""} onClick={() => setTab("library")}>Your {monster ? "monsters" : "creatures"} · {familyCount}</button><button className={tab === "roster" ? "active" : ""} onClick={() => setTab("roster")}>Explore the roster · {rosterCount}</button></div><label className="search-field"><Search size={16} /><input aria-label="Search creatures" placeholder={monster ? "Search monsters" : "Search creatures"} value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
    {tab === "library" ? <>
      {scenes.length ? <div className="scene-grid">{scenes.map((s) => {
        const revisions = snapshot.library.revisions.filter((r) => r.scene_id === s.id), cover = revisions.find((r) => r.id === s.accepted_revision_id) || revisions.at(-1);
        return <button key={s.id} className="scene-card" onClick={() => onOpen(s.id)}><div className="scene-cover">{cover ? <img src={window.studio.imageUrl(cover.thumbnail_path || cover.image_path)} alt={s.title} /> : <div className="empty-cover"><Dna size={35} /><span>Ready to draw</span></div>}<span className="scene-badge">{s.accepted_revision_id ? <><Check size={12} />Kept</> : s.creature?.asset === "equipment" ? "Clothing layer" : s.creature?.kind === "monster" ? "Monster" : "Creature"}</span><span className="version-count">{revisions.length} versions</span></div><div className="scene-info"><div><h3>{s.title}</h3><ArrowUpRight size={16} /></div><p>{s.creature && `${creatureName(s.creature)} · ${s.creature.gender} · ${s.creature.asset === "outfitted" ? s.creature.profession || s.creature.kind : s.creature.asset}`}</p><div className="card-bottom"><span>N / E / S · {s.aspect.replace("x", " × ")}</span></div></div></button>;
      })}</div> : <div className="empty-library"><Dna size={50} /><h2>{monster ? "Meet your next monster." : all.length ? "No matching creatures." : "Meet your first creature."}</h2><p>{monster ? "Choose an archetype, add design notes, or draw a random monster." : "Choose a pawn, wild species or monster archetype."}</p><button className="primary" onClick={() => onNew(preset)}><Plus size={16} />{monster ? "Create a monster" : "Create a creature"}</button></div>}</> : <div className="creature-roster">{visibleRosters.map(([heading, roster, kind]) => <section key={heading}><h2>{heading} <span className="muted">/ {roster.length}</span></h2>{roster.filter(([, name, description]) => `${name} ${description}`.toLowerCase().includes(query.toLowerCase())).map(([key, name, description]) => <button key={key} onClick={() => onNew({ kind, species: key })}><span><strong>{name}</strong><small>{description}</small></span><Plus size={16} /></button>)}</section>)}</div>}
  </div>;
}

export function CreatureActions({ scene, revision, onOpen }: { scene: Scene; revision?: Revision; onOpen: (id: string) => void }) {
  const { snapshot, run } = useStudio();
  const [equipment, setEquipment] = useState(false), [slot, setSlot] = useState("torso");
  const design = scene.creature!;
  async function derive(action: "body" | "equipment" | "opposite") {
    if (!revision) return;
    const id = await run("deriveCreature", { revisionId: revision.id, action, equipment: action === "equipment" ? slot : undefined });
    if (id) { setEquipment(false); onOpen(id); }
  }
  const disabled = !revision || !!snapshot.busy;
  return <div className="creature-asset-actions"><div><span className="eyebrow">FROM THIS VERSION</span><p>Each action draws a separate asset with its own history.</p></div>
    {design.kind !== "wild" && design.asset === "outfitted" && <><button disabled={disabled} onClick={() => void derive("body")}><UserRound size={16} />Draw base body</button><button disabled={disabled} onClick={() => setEquipment(true)}><Layers size={16} />Separate clothing</button></>}
    {design.asset !== "equipment" && <button disabled={disabled} onClick={() => void derive("opposite")}><Dna size={16} />Draw {design.gender === "male" ? "female" : "male"} variant</button>}
    {design.source_scene_id && <button className="quiet" onClick={() => onOpen(design.source_scene_id!)}>Open source creature <ArrowUpRight size={14} /></button>}
    {equipment && <Modal title="Separate one clothing piece" onClose={() => setEquipment(false)}><p className="muted">Choose a piece visible in the selected version. Each request creates one aligned north/east/south clothing sheet, with no body. Extract other pieces in separate requests.</p><label>Clothing piece<select aria-label="Clothing piece" value={slot} onChange={(e) => setSlot(e.target.value)}>{EQUIPMENT_SLOTS.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label><p className="field-help">Initial pieces share the source body's anchors. Fit and appearance on other races need visual review. If the piece is absent, the generator is asked to leave transparent cells.</p><div className="modal-actions"><button onClick={() => setEquipment(false)}>Cancel</button><button className="primary" disabled={disabled} onClick={() => void derive("equipment")}><Sparkles size={15} />Draw clothing piece</button></div></Modal>}
  </div>;
}
