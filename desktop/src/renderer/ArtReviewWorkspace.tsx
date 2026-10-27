import { Help } from "./Help";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Columns2, Download, ImagePlus, Upload, X } from "lucide-react";
import { DEFAULT_WEIGHTS } from "../shared/art";
import { ART_REVIEW_VERDICTS, reviewVerdictLabel, latestArtReview, type ArtReviewCase, type ArtReviewImage,
  type ArtReviewSet, type ArtReviewVerdict, type CreateArtReviewInput } from "../shared/art-reviews";
import type { Command, CommandMap, Library, Revision, Snapshot } from "../shared/types";
import { Viewer } from "./Viewer";
import "./art-reviews.css";

type Run = <K extends Command>(name: K, input: CommandMap[K]["input"]) => Promise<CommandMap[K]["output"] | undefined>;
function readLocal(key: string): any { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } }
function writeLocal(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Explicit save remains available. */ } }
function ReviewDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className="modal wide art-review-dialog" onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-heading"><h2>{title}</h2><button aria-label="Close review dialog" onClick={onClose}><X size={17} /></button></div>{children}
  </dialog>;
}
// A view model only: reviewed evidence does not become a new scene revision.
function viewRevision(image: ArtReviewImage, key: string): Revision {
  return { id: key, created_at: "", scene_id: "review", parent_id: "", job_id: "", status: "candidate", image_path: image.image_path,
    thumbnail_path: image.image_path, targets: DEFAULT_WEIGHTS, prompt: "", guide_ids: [], reference_ids: [], sha256: image.sha256, width: image.width, height: image.height };
}
function Evidence({ image, label, onOpen }: { image: ArtReviewImage; label: string; onOpen: () => void }) {
  return <button className="art-review-evidence" onClick={onOpen} aria-label={`Enlarge ${label}`}>
    <img src={window.studio.imageUrl(image.image_path)} alt={label} /><span>{label}</span><small>Enlarge</small>
  </button>;
}

export function ArtReviewWorkspace({ snapshot, run, notify, initialSetId, onCreate, onSelectSet }: {
  snapshot: Snapshot; run: Run; notify: (message: string) => void; initialSetId: string; onCreate: () => void; onSelectSet: (id: string) => void;
}) {
  const sets = snapshot.artReviews || [], key = `stronghold.art-review-position.${snapshot.settings.libraryPath}`;
  const pageRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{ setId: string; caseId: string }>(() => {
    const saved = readLocal(key);
    return { setId: initialSetId || saved?.setId || sets.at(-1)?.id || "", caseId: initialSetId && saved?.setId !== initialSetId ? "" : saved?.caseId || "" };
  });
  const [onlyUnanswered, setOnlyUnanswered] = useState(false), [importing, setImporting] = useState(false), [exporting, setExporting] = useState(false);
  const [enlarged, setEnlarged] = useState<{ image: ArtReviewImage; label: string } | null>(null);
  const set = sets.find(item => item.id === selection.setId) || sets.at(-1);
  const item = set?.cases.find(item => item.id === selection.caseId) || set?.cases.find(item => !latestArtReview(item)) || set?.cases[0];
  useEffect(() => {
    if (initialSetId) setSelection(current => current.setId === initialSetId ? current : { setId: initialSetId, caseId: "" });
  }, [initialSetId]);
  useEffect(() => { if (set && item) writeLocal(key, { setId: set.id, caseId: item.id }); }, [key, set?.id, item?.id]);
  useEffect(() => { pageRef.current?.scrollTo({ top: 0 }); }, [set?.id, item?.sha256]);
  const selectCase = (caseId: string) => { if (set) setSelection({ setId: set.id, caseId }); };
  const selectSet = (setId: string) => { setOnlyUnanswered(false); setSelection({ setId, caseId: "" }); onSelectSet(setId); };
  const answered = set?.cases.filter(item => latestArtReview(item)).length || 0;
  const unsure = set?.cases.filter(item => latestArtReview(item)?.verdict === "unsure").length || 0;
  const index = set?.cases.findIndex(value => value.id === item?.id) ?? -1;
  async function importSet() {
    setImporting(true);
    try { const id = await run("importArtReviews", undefined); if (id) { selectSet(id); notify("Review set opened. Your answers are saved in this library."); } }
    finally { setImporting(false); }
  }
  function nextUnanswered() {
    const next = set?.cases.find(value => value.id !== item?.id && !latestArtReview(value));
    if (next) selectCase(next.id); else notify("No unanswered comparisons remain. You can revisit any saved answer.");
  }
  return <div className="page art-review-page" ref={pageRef}>
    <div className="page-heading"><div><span className="eyebrow">YOUR VISUAL JUDGMENT</span><h1>Reviews<span className="heading-dot">.</span></h1><Help summary="About reviews"><p>Compare the evidence, choose what works, and keep your reasoning with the artwork.</p></Help></div>
      <div className="row"><button onClick={() => void importSet()} disabled={importing}><Upload size={16} />{importing ? "Importing…" : "Import review set"}</button><button className="primary" onClick={onCreate} disabled={!snapshot.library.scenes.some(scene => snapshot.library.revisions.filter(revision => revision.scene_id === scene.id).length > 1)}><ImagePlus size={16} />Review versions</button></div>
    </div>
    {snapshot.artReviewWarnings?.map(message => <p className="job-notice failed" role="alert" key={message}>{message}</p>)}
    {!set || !item ? <div className="art-review-empty"><Columns2 size={48} /><h2>A place to compare and decide.</h2><p>Choose two saved versions to start a review, or import a prepared set containing its images, requests, and interpretations.</p><p>From a scene, select a version and choose <b>Review comparison</b> to compare it with its parent.</p></div> : <div className="art-review-layout">
      <aside className="art-review-queue" aria-label="Review queue">
        <label className="label-title" htmlFor="review-set">Review set</label><select id="review-set" value={set.id} onChange={event => selectSet(event.target.value)}>{[...sets].reverse().map(value => <option value={value.id} key={value.id}>{value.title}</option>)}</select>
        <div className="art-review-progress"><strong>{answered} of {set.cases.length} answered</strong><progress value={answered} max={set.cases.length} aria-label="Review progress" />{unsure > 0 && <small>{unsure} marked unsure</small>}</div>
        <label className="art-review-filter"><input type="checkbox" checked={onlyUnanswered} onChange={event => setOnlyUnanswered(event.target.checked)} />Unanswered only</label>
        <div className="art-review-case-list">{set.cases.filter(value => !onlyUnanswered || !latestArtReview(value)).map((value, at) => {
          const answer = latestArtReview(value), preview = value.a.image || value.source_image;
          return <button key={value.id} className={value.id === item.id ? "selected" : ""} aria-current={value.id === item.id ? "true" : undefined} onClick={() => selectCase(value.id)}>
            {preview && <img src={window.studio.imageUrl(preview.image_path)} alt="" />}<span><strong>{value.title}</strong><small>{answer ? reviewVerdictLabel(value.kind, answer.verdict) : "Not answered"}</small></span>{answer && <Check size={13} />}
          </button>;
        })}{onlyUnanswered && answered === set.cases.length && <p className="muted">Every comparison has an answer. Clear the filter to revisit them.</p>}</div>
        <button disabled={exporting} onClick={async () => { setExporting(true); try { if (await run("exportArtReviews", { setId: set.id })) notify("Review evidence and answers exported."); } finally { setExporting(false); } }}><Download size={15} />{exporting ? "Exporting…" : "Export reviews & answers"}</button>
      </aside>
      <section className="art-review-content" aria-label="Selected comparison">
        <div className="art-review-case-heading"><div><span className="eyebrow">COMPARISON {index + 1} OF {set.cases.length}</span><h2>{item.title}</h2></div><div className="row"><button title="Previous comparison" aria-label="Previous comparison" disabled={index <= 0} onClick={() => selectCase(set.cases[index - 1].id)}><ChevronLeft size={18} /></button><button title="Next comparison" aria-label="Next comparison" disabled={index >= set.cases.length - 1} onClick={() => selectCase(set.cases[index + 1].id)}><ChevronRight size={18} /></button></div></div>
        <div className="art-review-request"><span className="eyebrow">ORIGINAL REQUEST</span><p>{item.request}</p>{item.criteria.length > 0 && <ul>{item.criteria.map((criterion, at) => <li key={at}>{criterion}</li>)}</ul>}</div>
        {item.kind === "images" ? <div className="art-review-viewer"><Viewer key={item.sha256} revision={viewRevision(item.b.image!, `${set.id}-${item.id}-b`)} parent={viewRevision(item.a.image!, `${set.id}-${item.id}-a`)} initialMode="side" comparisonLabels={{ a: `A · ${item.a.label}`, b: `B · ${item.b.label}` }} /></div>
          : <div className="art-review-interpretations"><div className="art-review-source"><span className="eyebrow">SOURCE ARTWORK</span><button onClick={() => setEnlarged({ image: item.source_image!, label: "Source artwork" })}><img src={window.studio.imageUrl(item.source_image!.image_path)} alt="Source artwork for the original request" /><small>Enlarge source artwork</small></button></div><div className="art-review-text-pair">{(["a", "b"] as const).map(side => <article key={side}><h3>{side.toUpperCase()} · {item[side].label}</h3><p>{item[side].text}</p>{item[side].image && <Evidence image={item[side].image!} label={`${side.toUpperCase()} detail`} onOpen={() => setEnlarged({ image: item[side].image!, label: `${side.toUpperCase()} detail` })} />}</article>)}</div></div>}
        {item.kind === "images" && (item.a.text || item.b.text) && <div className="art-review-text-pair">{(["a", "b"] as const).map(side => <article key={side}><h3>{side.toUpperCase()} · {item[side].label}</h3><p>{item[side].text || "No additional interpretation."}</p></article>)}</div>}
        {(item.details.length > 0 || (item.kind === "images" && item.source_image)) && <div className="art-review-details" aria-label="Source and detail evidence">
          {item.kind === "images" && item.source_image && <Evidence image={item.source_image} label="Original source" onOpen={() => setEnlarged({ image: item.source_image!, label: "Original source" })} />}
          {item.details.map((detail, at) => <Evidence key={at} image={detail.image} label={detail.label} onOpen={() => setEnlarged(detail)} />)}
        </div>}
        <ReviewAnswer key={`${set.id}-${item.sha256}-${latestArtReview(item)?.id || "new"}`} set={set} item={item} run={run} storageKey={`stronghold.art-review-draft.${snapshot.settings.libraryPath}.${set.id}.${item.sha256}`} onNext={nextUnanswered} />
        <details className="art-review-identities"><summary>Evidence and answer history</summary><p>Case: {item.id}<br />Evidence: {item.sha256}</p>{Object.entries(set.provenance).map(([name, value]) => <p key={name}>{name}: {value}</p>)}{item.judgments.map(answer => <p key={answer.id}><b>{new Date(answer.reviewed_at).toLocaleString()} · {reviewVerdictLabel(item.kind, answer.verdict)}</b><br />{answer.note || "No note."}</p>)}</details>
      </section>
    </div>}
    {enlarged && <ReviewDialog title={enlarged.label} onClose={() => setEnlarged(null)}><div className="art-review-enlarged"><Viewer revision={viewRevision(enlarged.image, `evidence-${enlarged.image.sha256}`)} /></div></ReviewDialog>}
  </div>;
}

function ReviewAnswer({ set, item, run, storageKey, onNext }: { set: ArtReviewSet; item: ArtReviewCase; run: Run; storageKey: string; onNext: () => void }) {
  const latest = latestArtReview(item), savedDraft = readLocal(storageKey);
  const [verdict, setVerdict] = useState<ArtReviewVerdict | "">(() => ART_REVIEW_VERDICTS.includes(savedDraft?.verdict) ? savedDraft.verdict : latest?.verdict || "");
  const [note, setNote] = useState(() => typeof savedDraft?.note === "string" ? savedDraft.note.slice(0, 8000) : latest?.note || "");
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const dirty = verdict !== (latest?.verdict || "") || note !== (latest?.note || "");
  function draft(nextVerdict: ArtReviewVerdict | "", nextNote: string) {
    setVerdict(nextVerdict); setNote(nextNote); setError(""); writeLocal(storageKey, { verdict: nextVerdict, note: nextNote });
  }
  async function save(next: boolean) {
    if (!verdict) return;
    if (!dirty && latest) { if (next) onNext(); return; }
    setSaving(true); setError("");
    try {
      const result = await run("saveArtReview", { setId: set.id, caseId: item.id, caseSha256: item.sha256,
        previousJudgmentId: latest?.id || "", verdict, note });
      if (!result) { setError("Your answer was not saved. Check the message and try again."); return; }
      try { localStorage.removeItem(storageKey); } catch {}
      if (next) onNext();
    } finally { setSaving(false); }
  }
  return <section className="art-review-answer" aria-label="Your review answer"><h3>{item.kind === "interpretations" ? "Which interpretation preserves your whole request?" : "Which image best follows your direction?"}</h3>
    {item.kind === "interpretations" && <p className="art-review-fidelity-hint">Check the target, where the change applies, important qualifiers, and all matching objects.</p>}
    <div className="art-review-verdicts" role="radiogroup" aria-label="Your verdict">{ART_REVIEW_VERDICTS.map(value => <label className={verdict === value ? "selected" : ""} key={value}>
      <input type="radio" name={`verdict-${item.id}`} value={value} checked={verdict === value} onChange={() => draft(value, note)} disabled={saving} /><span>{reviewVerdictLabel(item.kind, value)}</span>
    </label>)}</div>
    <label className="label-title" htmlFor="art-review-note">Your reasoning (optional)</label><textarea id="art-review-note" rows={3} maxLength={8000} value={note} disabled={saving} onChange={event => draft(verdict, event.target.value)} placeholder="For example: B fixes the wall height, but the camera angle is still wrong." />
    <div className="art-review-save"><p role="status">{saving ? "Saving…" : dirty ? "Draft — save your answer when ready." : latest ? `Saved ${new Date(latest.reviewed_at).toLocaleString()}` : "No answer saved yet."}<small>Reviewing and saving answers uses no API requests.</small></p><div className="row"><button disabled={!verdict || saving || (!dirty && !!latest)} onClick={() => void save(false)}>Save answer</button><button className="primary" disabled={!verdict || saving} onClick={() => void save(true)}>Save & next <ChevronRight size={16} /></button></div></div>
    {error && <p role="alert" className="error-text">{error}</p>}
  </section>;
}

export function CreateArtReviewDialog({ library, initial, run, onClose, onCreated }: {
  library: Library; initial: CreateArtReviewInput; run: Run; onClose: () => void; onCreated: (id: string) => void;
}) {
  const eligible = library.scenes.filter(scene => library.revisions.filter(revision => revision.scene_id === scene.id).length > 1);
  const initialScene = library.revisions.find(revision => revision.id === initial.revisionB)?.scene_id || eligible[0]?.id || "";
  const [sceneId, setSceneId] = useState(initialScene), [a, setA] = useState(initial.revisionA), [b, setB] = useState(initial.revisionB);
  const versions = library.revisions.filter(revision => revision.scene_id === sceneId), scene = eligible.find(scene => scene.id === sceneId);
  const revisionA = versions.find(value => value.id === a) || versions.at(-2), revisionB = versions.find(value => value.id === b) || versions.at(-1);
  const [title, setTitle] = useState(initial.title || (scene ? `Review · ${scene.title}` : "")), [request, setRequest] = useState(initial.request);
  const [creating, setCreating] = useState(false);
  const preview = (revision?: Revision) => revision && <img src={window.studio.imageUrl(revision.thumbnail_path || revision.image_path)} alt="Selected version preview" />;
  return <ReviewDialog title="Review saved versions" onClose={onClose}><form className="art-review-create" onSubmit={async event => {
    event.preventDefault(); if (!revisionA || !revisionB) return;
    setCreating(true); try { const id = await run("createArtReview", { revisionA: revisionA.id, revisionB: revisionB.id, title, request }); if (id) onCreated(id); } finally { setCreating(false); }
  }}>
    {!eligible.length ? <p>Import or generate at least two versions of one scene before creating a comparison.</p> : <>
      <label>Scene<select value={sceneId} onChange={event => { setSceneId(event.target.value); setA(""); setB(""); setRequest(""); setTitle(`Review · ${eligible.find(scene => scene.id === event.target.value)?.title || "Scene"}`); }}>{eligible.map(scene => <option key={scene.id} value={scene.id}>{scene.title}</option>)}</select></label>
      <div className="art-review-pickers">{(["a", "b"] as const).map(side => <label key={side}>Version {side.toUpperCase()}<select aria-label={`Version ${side.toUpperCase()}`} value={(side === "a" ? revisionA : revisionB)?.id || ""} onChange={event => side === "a" ? setA(event.target.value) : setB(event.target.value)}>{versions.map((revision, index) => <option key={revision.id} value={revision.id}>V{index + 1} · {revision.status} · {new Date(revision.created_at).toLocaleString()}</option>)}</select>{preview(side === "a" ? revisionA : revisionB)}</label>)}</div>
      <label>Review title<input maxLength={250} value={title} onChange={event => setTitle(event.target.value)} required /></label>
      <label>Original request<textarea rows={4} maxLength={12000} value={request} onChange={event => setRequest(event.target.value)} required placeholder="What should these versions achieve? Include the correction and any important limits." /></label>
    </>}
    <div className="modal-actions"><button type="button" onClick={onClose} disabled={creating}>Cancel</button><button className="primary" disabled={creating || !request.trim() || !title.trim() || !revisionA || !revisionB || revisionA.id === revisionB.id}>{creating ? "Preparing images…" : "Create comparison"}</button></div>
  </form></ReviewDialog>;
}
