import { useEffect, useMemo, useRef, useState } from "react";
import { Grid2X2, MousePointer2 } from "lucide-react";
import type { Revision, Scene } from "../shared/types";
import { Help } from "./Help";
import { PATH_TILES, pathMaskAt } from "../shared/paths";
import { WALL_TILES } from "../shared/walls";

type AssetKind = "terrain" | "paths" | "walls";
type PaintMode = "path" | "wall" | "erase";
const SIZE = 1024;
const CELLS = 16;
const CELL = SIZE / CELLS;
function samplePathMap() {
  return Array.from({ length: CELLS }, (_, y) => Array.from({ length: CELLS }, (_, x) => x === 8 || y === 8 ? "#" : ".").join(""));
}
function sampleWallMap() {
  return Array.from({ length: CELLS }, (_, y) => Array.from({ length: CELLS }, (_, x) =>
    (x === 3 || x === 12) && y >= 3 && y <= 12 && y !== 8 ||
    (y === 3 || y === 12) && x >= 3 && x <= 12 && x !== 8 ? "#" : ".").join(""));
}

function assetScenes(scenes: Scene[], kind: AssetKind) {
  return scenes.filter((scene) => kind === "terrain" ? !!scene.terrain : kind === "paths" ? !!scene.paths : !!scene.walls)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

function chooseRevision(scene: Scene | undefined, revisions: Revision[]) {
  if (!scene) return undefined;
  const options = revisions.filter((revision) => revision.scene_id === scene.id);
  return options.find((revision) => revision.id === scene.accepted_revision_id) || options.at(-1);
}

export function AssetLayoutPreview({ scenes, revisions }: { scenes: Scene[]; revisions: Revision[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const candidates = useMemo(() => ({
    terrain: assetScenes(scenes, "terrain"), paths: assetScenes(scenes, "paths"), walls: assetScenes(scenes, "walls"),
  }), [scenes]);
  const [sceneIds, setSceneIds] = useState<Record<AssetKind, string>>({ terrain: "", paths: "", walls: "" });
  const [revisionIds, setRevisionIds] = useState<Record<AssetKind, string>>({ terrain: "", paths: "", walls: "" });
  const [pathsMap, setPathsMap] = useState(samplePathMap);
  const [wallsMap, setWallsMap] = useState(sampleWallMap);
  const [paintMode, setPaintMode] = useState<PaintMode>("path");
  const [error, setError] = useState("");

  useEffect(() => {
    setSceneIds((current) => {
      const next = { ...current };
      (Object.keys(candidates) as AssetKind[]).forEach((kind) => {
        if (!candidates[kind].some((scene) => scene.id === next[kind])) next[kind] = candidates[kind][0]?.id || "";
      });
      return next;
    });
  }, [candidates]);

  const selectedScenes = useMemo(() => ({
    terrain: scenes.find((scene) => scene.id === sceneIds.terrain),
    paths: scenes.find((scene) => scene.id === sceneIds.paths),
    walls: scenes.find((scene) => scene.id === sceneIds.walls),
  }), [scenes, sceneIds]);
  const selectedRevisions = useMemo(() => ({
    terrain: revisions.find((revision) => revision.id === revisionIds.terrain) || chooseRevision(selectedScenes.terrain, revisions),
    paths: revisions.find((revision) => revision.id === revisionIds.paths) || chooseRevision(selectedScenes.paths, revisions),
    walls: revisions.find((revision) => revision.id === revisionIds.walls) || chooseRevision(selectedScenes.walls, revisions),
  }), [revisions, revisionIds, selectedScenes]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let alive = true;
    setError("");
    const sources = (Object.keys(selectedRevisions) as AssetKind[]).map((kind) => {
      const revision = selectedRevisions[kind];
      if (!revision) return Promise.resolve([kind, null] as const);
      return new Promise<readonly [AssetKind, HTMLImageElement | null]>((resolve) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => resolve([kind, image] as const);
        image.onerror = () => resolve([kind, null] as const);
        image.src = window.studio.imageUrl(revision.image_path);
      });
    });
    void Promise.all(sources).then((loaded) => {
      if (!alive) return;
      const images = Object.fromEntries(loaded) as Record<AssetKind, HTMLImageElement | null>;
      if ((selectedRevisions.terrain && !images.terrain) || (selectedRevisions.paths && !images.paths) || (selectedRevisions.walls && !images.walls))
        setError("An asset image could not be opened. Its library record is unchanged.");
      const ctx = el.getContext("2d")!;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.imageSmoothingEnabled = false;
      if (images.terrain) {
        const pattern = ctx.createPattern(images.terrain, "repeat");
        if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(0, 0, SIZE, SIZE); }
      } else {
        ctx.fillStyle = "#344033"; ctx.fillRect(0, 0, SIZE, SIZE);
        for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) {
          ctx.fillStyle = (x + y) % 2 ? "#3a4839" : "#414e3e";
          ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        }
      }
      function drawLayer(image: HTMLImageElement | null, map: string[], tiles: typeof PATH_TILES) {
        if (!image) return;
        map.forEach((row, y) => [...row].forEach((value, x) => {
          if (value !== "#") return;
          const mask = pathMaskAt(map, x, y);
          if (mask < 0) return;
          const tile = tiles[mask];
          ctx.drawImage(image, tile.x, tile.y, 64, 64, x * CELL, y * CELL, CELL, CELL);
        }));
      }
      drawLayer(images.paths, pathsMap, PATH_TILES);
      drawLayer(images.walls, wallsMap, WALL_TILES);
      ctx.beginPath();
      ctx.strokeStyle = "#e7d8a322";
      ctx.lineWidth = 1;
      for (let at = 0; at <= SIZE; at += CELL) {
        ctx.moveTo(at + 0.5, 0); ctx.lineTo(at + 0.5, SIZE);
        ctx.moveTo(0, at + 0.5); ctx.lineTo(SIZE, at + 0.5);
      }
      ctx.stroke();
    });
    return () => { alive = false; };
  }, [selectedRevisions, pathsMap, wallsMap]);

  function selectScene(kind: AssetKind, id: string) {
    const scene = scenes.find((item) => item.id === id);
    const revision = chooseRevision(scene, revisions);
    setSceneIds((current) => ({ ...current, [kind]: id }));
    setRevisionIds((current) => ({ ...current, [kind]: revision?.id || "" }));
  }

  function selectRevision(kind: AssetKind, id: string) {
    setRevisionIds((current) => ({ ...current, [kind]: id }));
  }

  function paint(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(CELLS - 1, Math.floor((event.clientX - rect.left) / rect.width * CELLS)));
    const y = Math.max(0, Math.min(CELLS - 1, Math.floor((event.clientY - rect.top) / rect.height * CELLS)));
    const update = (map: string[], set: (next: string[]) => void) => {
      const next = map.map((row, rowIndex) => rowIndex === y ? row.slice(0, x) + (row[x] === "#" ? "." : "#") + row.slice(x + 1) : row);
      set(next);
    };
    if (paintMode === "path") update(pathsMap, setPathsMap);
    else if (paintMode === "wall") update(wallsMap, setWallsMap);
    else {
      setPathsMap((map) => map.map((row, rowIndex) => rowIndex === y ? row.slice(0, x) + "." + row.slice(x + 1) : row));
      setWallsMap((map) => map.map((row, rowIndex) => rowIndex === y ? row.slice(0, x) + "." + row.slice(x + 1) : row));
    }
  }

  const hasAny = Object.values(selectedRevisions).some(Boolean);
  return (
    <div className="page asset-layout-page">
      <div className="page-heading">
        <div><span className="eyebrow">LOCAL ASSET COMPOSITION</span><h1>Combined layout preview<span className="heading-dot">.</span></h1>
          <Help summary="About layout preview"><p>Place connected paths and walls over a repeating terrain texture to inspect how the materials work together.</p></Help></div>
      </div>
      <div className="asset-layout-controls">
        {(["terrain", "paths", "walls"] as AssetKind[]).map((kind) => {
          const label = kind === "terrain" ? "Terrain" : kind === "paths" ? "Paths" : "Walls";
          const options = selectedScenes[kind] ? revisions.filter((revision) => revision.scene_id === selectedScenes[kind]?.id) : [];
          return <section className="asset-picker" key={kind}>
            <label>{label} asset<select aria-label={`${label} asset`} value={sceneIds[kind]} onChange={(event) => selectScene(kind, event.target.value)}>
              <option value="">No {label.toLowerCase()} selected</option>
              {candidates[kind].map((scene) => <option key={scene.id} value={scene.id}>{scene.title}</option>)}
            </select></label>
            <label>Version<select aria-label={`${label} version`} disabled={!options.length} value={selectedRevisions[kind]?.id || ""} onChange={(event) => selectRevision(kind, event.target.value)}>
              {options.map((revision, index) => <option key={revision.id} value={revision.id}>{revision.id === selectedScenes[kind]?.accepted_revision_id ? "Kept" : `Version ${index + 1}`} · {revision.created_at ? new Date(revision.created_at).toLocaleDateString() : revision.id.slice(0, 8)}</option>)}
            </select></label>
          </section>;
        })}
      </div>
      <div className="asset-layout-toolbar" role="toolbar" aria-label="Layout painting tools">
        <span className="eyebrow">MAP · 16 × 16 CELLS</span>
        <button className={paintMode === "path" ? "active" : ""} onClick={() => setPaintMode("path")}><Grid2X2 size={15} />Path</button>
        <button className={paintMode === "wall" ? "active" : ""} onClick={() => setPaintMode("wall")}><Grid2X2 size={15} />Wall</button>
        <button className={paintMode === "erase" ? "active" : ""} onClick={() => setPaintMode("erase")}><MousePointer2 size={15} />Erase</button>
        <button className="quiet" onClick={() => { setPathsMap(samplePathMap()); setWallsMap(sampleWallMap()); }}>Reset sample layout</button>
      </div>
      <div className="asset-layout-canvas-wrap">
        <canvas ref={canvas} width={SIZE} height={SIZE} onPointerDown={paint} aria-label="Combined terrain, path and wall layout preview" />
        {!hasAny && <div className="asset-layout-empty">Choose any saved terrain, path or wall asset to preview it in the layout.</div>}
      </div>
      {error && <p className="error-text">{error}</p>}
      <p className="asset-layout-note">This preview uses your saved PNGs and local tile connections. Click cells to add or remove paths and walls; it does not change the artwork in your library.</p>
    </div>
  );
}
