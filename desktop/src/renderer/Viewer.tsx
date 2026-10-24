import { useEffect, useRef, useState } from "react";
import {
  Columns2,
  Grid2X2,
  Maximize,
  MousePointer2,
  Pencil,
  ScanLine,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Annotation, Point, Revision } from "../shared/types";
import { DEFAULT_PREVIEW_GRID, normalizePreviewGrid, previewGridLines, previewSmoothing, type PreviewGrid, type PreviewSampling } from "../shared/preview";
import { PATH_PREVIEW_MAP, PATH_TILES, pathMaskAt } from "../shared/paths";

const gridKey = (id = "") => `stronghold.preview-grid.${id}`;
function savedGrid(id?: string, cell = 32): PreviewGrid {
  try { return normalizePreviewGrid({ cell, ...JSON.parse(localStorage.getItem(gridKey(id)) || "{}") }); }
  catch { return { ...DEFAULT_PREVIEW_GRID, cell }; }
}
function savedSampling(): PreviewSampling {
  try { const value = localStorage.getItem("stronghold.preview-sampling"); if (value === "smooth" || value === "pixels") return value; } catch { /* Use the existing automatic preview. */ }
  return "auto";
}
type Mode = "single" | "side" | "wipe" | "repeat" | "connections";
interface Props {
  revision?: Pick<Revision, "id" | "image_path" | "width" | "height">;
  parent?: Revision;
  annotations?: Annotation[];
  disabled?: boolean;
  tileable?: boolean;
  pathSheet?: boolean;
  wallSheet?: boolean;
  onHighlight?: (points: Point[], guide: string) => void;
  initialMode?: "single" | "side";
  comparisonLabels?: { a: string; b: string };
}
export function Viewer({
  revision,
  parent,
  annotations = [],
  disabled,
  tileable,
  pathSheet,
  wallSheet,
  onHighlight,
  initialMode = "single",
  comparisonLabels,
}: Props) {
  const connectedSheet = pathSheet || wallSheet;
  const canvas = useRef<HTMLCanvasElement>(null),
    box = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement | null>(null),
    connections = useRef<HTMLCanvasElement | null>(null),
    previous = useRef<HTMLImageElement | null>(null);
  const view = useRef({
    width: 1,
    height: 1,
    zoom: 1,
    panX: 0,
    panY: 0,
    wipe: 0.5,
    fit: true,
  });
  const drag = useRef<{
      kind: "pan" | "draw" | "wipe";
      x: number;
      y: number;
    } | null>(null),
    points = useRef<Point[]>([]),
    space = useRef(false);
  const [mode, setMode] = useState<Mode>(initialMode),
    [grid, setGrid] = useState(false),
    [gridConfig, setGridConfig] = useState<PreviewGrid>(() => savedGrid(revision?.id, connectedSheet ? 64 : 32)),
    [sampling, setSampling] = useState<PreviewSampling>(savedSampling),
    [drawing, setDrawing] = useState(false),
    [zoomLabel, setZoomLabel] = useState("Fit"),
    [loadError, setLoadError] = useState("");
  useEffect(() => { setGridConfig(savedGrid(revision?.id, connectedSheet ? 64 : 32)); }, [revision?.id, connectedSheet]);
  function changeGrid(value: Partial<PreviewGrid>) {
    const next = normalizePreviewGrid({ ...gridConfig, ...value });
    setGridConfig(next);
    try { localStorage.setItem(gridKey(revision?.id), JSON.stringify(next)); } catch { /* The overlay remains usable. */ }
  }
  const redraw = useRef(() => {}),
    fitLatest = useRef(() => {});
  const selectedRect = () => {
    const v = view.current,
      img = image.current;
    if (!img) return { x: 0, y: 0, width: 1, height: 1 };
    const paneWidth = mode === "side" ? (v.width - 12) / 2 : v.width;
    const start = mode === "side" ? paneWidth + 12 : 0;
    return {
      x: start + paneWidth / 2 - (img.naturalWidth * v.zoom) / 2 + v.panX,
      y: v.height / 2 - (img.naturalHeight * v.zoom) / 2 + v.panY,
      width: img.naturalWidth * v.zoom,
      height: img.naturalHeight * v.zoom,
    };
  };
  function fit() {
    const v = view.current,
      img = image.current;
    if (!img) return;
    const width = mode === "side" ? (v.width - 12) / 2 : v.width;
    const imageWidth = mode === "connections" ? PATH_PREVIEW_MAP[0].length * 64 : Math.max(img.naturalWidth, mode === "side" ? previous.current?.naturalWidth || 0 : 0);
    const imageHeight = mode === "connections" ? PATH_PREVIEW_MAP.length * 64 : Math.max(img.naturalHeight, mode === "side" ? previous.current?.naturalHeight || 0 : 0);
    v.zoom = Math.max(
      0.005,
      Math.min(
        (width - 64) / (imageWidth * (mode === "repeat" ? 3 : 1)),
        (v.height - 64) / (imageHeight * (mode === "repeat" ? 3 : 1)),
      ),
    );
    v.panX = 0;
    v.panY = 0;
    v.fit = true;
    redraw.current();
  }
  function zoom(factor: number, absolute = false) {
    const v = view.current;
    v.zoom = Math.max(0.005, Math.min(32, absolute ? factor : v.zoom * factor));
    v.fit = false;
    redraw.current();
  }
  fitLatest.current = fit;
  useEffect(() => {
    let alive = true;
    setLoadError("");
    image.current = null;
    connections.current = null;
    previous.current = null;
    points.current = [];
    setDrawing(false);
    if (!revision) {
      redraw.current();
      return;
    }
    const current = new Image();
    current.crossOrigin = "anonymous";
    current.onload = () => {
      if (alive) {
        image.current = current;
        if (connectedSheet) {
          const mosaic = document.createElement("canvas");
          mosaic.width = PATH_PREVIEW_MAP[0].length * 64; mosaic.height = PATH_PREVIEW_MAP.length * 64;
          const ctx = mosaic.getContext("2d")!; ctx.imageSmoothingEnabled = false;
          PATH_PREVIEW_MAP.forEach((row, y) => [...row].forEach((_, x) => {
            const mask = pathMaskAt(PATH_PREVIEW_MAP, x, y);
            if (mask >= 0) { const tile = PATH_TILES[mask]; ctx.drawImage(current, tile.x, tile.y, 64, 64, x * 64, y * 64, 64, 64); }
          }));
          connections.current = mosaic;
        }
        fitLatest.current();
      }
    };
    current.onerror = () => {
      if (alive) {
        setLoadError(
          "This PNG could not be opened. Its library record is preserved.",
        );
        redraw.current();
      }
    };
    current.src = window.studio.imageUrl(revision.image_path);
    if (parent) {
      const before = new Image();
      before.crossOrigin = "anonymous";
      before.onload = () => {
        if (alive) {
          previous.current = before;
          if (view.current.fit) fitLatest.current(); else redraw.current();
        }
      };
      before.onerror = () => { if (alive) { setLoadError("The comparison image could not be opened. Its record was preserved."); redraw.current(); } };
      before.src = window.studio.imageUrl(parent.image_path);
    }
    return () => {
      alive = false;
    };
  }, [revision?.id, parent?.id, connectedSheet]);
  useEffect(() => {
    fit();
  }, [mode]);
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      view.current.width = rect.width;
      view.current.height = rect.height;
      if (view.current.fit) fitLatest.current();
      else redraw.current();
    });
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          (event.target as HTMLElement)?.tagName,
        )
      )
        return;
      if (event.code === "Space") {
        space.current = true;
        event.preventDefault();
      }
      if (event.key === "Escape") {
        points.current = [];
        setDrawing(false);
        drag.current = null;
        redraw.current();
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") space.current = false;
    };
    const blur = () => {
      space.current = false;
      drag.current = null;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  redraw.current = () => {
    const el = canvas.current;
    if (!el) return;
    const v = view.current,
      dpr = window.devicePixelRatio || 1;
    el.width = Math.max(1, Math.round(v.width * dpr));
    el.height = Math.max(1, Math.round(v.height * dpr));
    const ctx = el.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = previewSmoothing(sampling, v.zoom);
    ctx.fillStyle = "#141919";
    ctx.fillRect(0, 0, v.width, v.height);
    const paneWidth = mode === "side" ? (v.width - 12) / 2 : v.width;
    function paint(
      img: HTMLImageElement | null,
      start: number,
      clipLeft = start,
      clipWidth = paneWidth,
    ) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(clipLeft, 0, clipWidth, v.height);
      ctx.clip();
      for (let x = start; x < start + paneWidth; x += 20)
        for (let y = 0; y < v.height; y += 20) {
          ctx.fillStyle =
            (Math.floor((x - start) / 20) + Math.floor(y / 20)) % 2
              ? "#1d2322"
              : "#202625";
          ctx.fillRect(x, y, 20, 20);
        }
      if (img) {
        const source = mode === "connections" && connections.current ? connections.current : img;
        const imageWidth = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
        const imageHeight = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;
        const x =
            start + paneWidth / 2 - (imageWidth * v.zoom) / 2 + v.panX,
          y = v.height / 2 - (imageHeight * v.zoom) / 2 + v.panY;
        const offsets = mode === "repeat" ? [-1, 0, 1] : [0];
        for (const row of offsets) for (const col of offsets) ctx.drawImage(source,
          x + col * imageWidth * v.zoom, y + row * imageHeight * v.zoom,
          imageWidth * v.zoom, imageHeight * v.zoom);
        if (grid && mode !== "repeat" && mode !== "connections") {
          const config = img === previous.current && parent ? savedGrid(parent.id, connectedSheet ? 64 : 32) : gridConfig;
          ctx.beginPath();
          ctx.strokeStyle = "#d8b78a38";
          ctx.lineWidth = 1;
          for (const at of previewGridLines(img.naturalWidth, config.x, config.cell, v.zoom)) {
            const gx = x + at * v.zoom;
            ctx.moveTo(gx, y);
            ctx.lineTo(gx, y + img.naturalHeight * v.zoom);
          }
          for (const at of previewGridLines(img.naturalHeight, config.y, config.cell, v.zoom)) {
            const gy = y + at * v.zoom;
            ctx.moveTo(x, gy);
            ctx.lineTo(x + img.naturalWidth * v.zoom, gy);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    if (mode === "side") {
      paint(previous.current, 0);
      paint(image.current, paneWidth + 12);
    } else if (mode === "wipe" && previous.current) {
      paint(previous.current, 0, 0, v.width * v.wipe);
      paint(image.current, 0, v.width * v.wipe, v.width * (1 - v.wipe));
      ctx.fillStyle = "#e1bc83";
      ctx.fillRect(v.width * v.wipe - 1, 0, 2, v.height);
    } else paint(image.current, 0);
    const rect = selectedRect();
    function polygon(list: Point[], live = false) {
      if (!list.length) return;
      ctx.beginPath();
      list.forEach((p, index) => {
        const x = rect.x + p.x * rect.width,
          y = rect.y + p.y * rect.height;
        index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      if (!live) ctx.closePath();
      ctx.fillStyle = "#e0b57924";
      ctx.strokeStyle = "#e0b579";
      ctx.lineWidth = 2;
      if (!live) ctx.fill();
      ctx.stroke();
    }
    for (const annotation of annotations.filter(
      (x) => x.status !== "dismissed" && mode !== "repeat" && mode !== "connections",
    ))
      polygon(annotation.points);
    polygon(points.current, true);
    setZoomLabel(`${Math.round(v.zoom * 100)}%`);
  };
  useEffect(() => {
    redraw.current();
  });
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const v = view.current,
        rect = el.getBoundingClientRect(),
        x = event.clientX - rect.left,
        y = event.clientY - rect.top,
        paneWidth = mode === "side" ? (v.width - 12) / 2 : v.width,
        start = mode === "side" && x > paneWidth ? paneWidth + 12 : 0,
        centerX = start + paneWidth / 2,
        centerY = v.height / 2,
        old = v.zoom,
        next = Math.max(
          0.005,
          Math.min(32, old * Math.exp(-event.deltaY * 0.001)),
        );
      v.panX = (v.panX + centerX - x) * (next / old) - centerX + x;
      v.panY = (v.panY + centerY - y) * (next / old) - centerY + y;
      v.zoom = next;
      v.fit = false;
      redraw.current();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [mode]);
  function local(event: React.PointerEvent) {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function normalized(point: Point) {
    const rect = selectedRect();
    return {
      x: Math.max(0, Math.min(1, (point.x - rect.x) / rect.width)),
      y: Math.max(0, Math.min(1, (point.y - rect.y) / rect.height)),
    };
  }
  function pointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!image.current) return;
    const p = local(event);
    if (event.button === 1 || space.current)
      drag.current = { kind: "pan", ...p };
    else if (event.button === 0 && drawing) {
      const r = selectedRect();
      if (p.x < r.x || p.x > r.x + r.width || p.y < r.y || p.y > r.y + r.height)
        return;
      points.current = [normalized(p)];
      drag.current = { kind: "draw", ...p };
    } else if (event.button === 0 && mode === "wipe")
      drag.current = { kind: "wipe", ...p };
    else if (event.button === 0) drag.current = { kind: "pan", ...p };
    else return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const active = drag.current;
    if (!active) return;
    const p = local(event),
      v = view.current;
    if (active.kind === "pan") {
      v.panX += p.x - active.x;
      v.panY += p.y - active.y;
      v.fit = false;
    } else if (active.kind === "wipe")
      v.wipe = Math.max(0.02, Math.min(0.98, p.x / v.width));
    else if (
      points.current.length < 600 &&
      Math.hypot(p.x - active.x, p.y - active.y) > 2
    )
      points.current.push(normalized(p));
    else return;
    active.x = p.x;
    active.y = p.y;
    redraw.current();
  }
  function pointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    const active = drag.current;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (
      active?.kind === "draw" &&
      points.current.length >= 3 &&
      image.current
    ) {
      const captured = [...points.current],
        img = image.current,
        guide = document.createElement("canvas");
      guide.width = img.naturalWidth;
      guide.height = img.naturalHeight;
      const ctx = guide.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      ctx.beginPath();
      captured.forEach((p, index) => {
        index
          ? ctx.lineTo(p.x * guide.width, p.y * guide.height)
          : ctx.moveTo(p.x * guide.width, p.y * guide.height);
      });
      ctx.closePath();
      ctx.fillStyle = "#e1b46d40";
      ctx.fill();
      ctx.strokeStyle = "#f2bd70";
      ctx.lineWidth = Math.max(2, img.naturalWidth / 500);
      ctx.stroke();
      onHighlight?.(captured, guide.toDataURL("image/png"));
    }
    points.current = [];
    setDrawing(false);
    redraw.current();
  }
  return (
    <div className="viewer">
      <div className="viewer-toolbar">
        <div className="button-group">
          {connectedSheet && <button type="button" disabled={!revision} title="Connections preview" className={mode === "connections" ? "active" : ""}
            onClick={() => { setMode("connections"); setDrawing(false); }}>
            <Grid2X2 size={15} /><span>Connections preview</span>
          </button>}
          {tileable && <button type="button" disabled={!revision} title="Repeat preview" className={mode === "repeat" ? "active" : ""}
            onClick={() => { setMode("repeat"); setDrawing(false); }}>
            <Grid2X2 size={15} /><span>Repeat preview</span>
          </button>}
          <button type="button"
            title="Single image"
            className={mode === "single" ? "active" : ""}
            onClick={() => setMode("single")}
          >
            <MousePointer2 size={15} />
            <span>Single</span>
          </button>
          <button type="button"
            disabled={!parent}
            title="Side by side"
            className={mode === "side" ? "active" : ""}
            onClick={() => setMode("side")}
          >
            <Columns2 size={15} />
            <span>Compare</span>
          </button>
          <button type="button"
            disabled={!parent}
            title="Wipe comparison"
            className={mode === "wipe" ? "active" : ""}
            onClick={() => setMode("wipe")}
          >
            <ScanLine size={15} />
            <span>Wipe</span>
          </button>
        </div>
        <div className="viewer-tools">
          <button type="button"
            title="Zoom out"
            disabled={!revision}
            onClick={() => zoom(1 / 1.25)}
          >
            <ZoomOut size={16} />
          </button>
          <span className="zoom-label">{revision ? zoomLabel : "—"}</span>
          <button type="button"
            title="Zoom in"
            disabled={!revision}
            onClick={() => zoom(1.25)}
          >
            <ZoomIn size={16} />
          </button>
          <button type="button" disabled={!revision} onClick={fit} title="Fit image">
            <Maximize size={15} />
            Fit
          </button>
          <button type="button" disabled={!revision} onClick={() => zoom(1, true)}>
            1:1
          </button>
          <button type="button" disabled={!revision} onClick={() => zoom(0.25, true)}>
            Game
          </button>
          <select className="preview-sampling" aria-label="Preview sampling" title="Display only; does not change the PNG"
            value={sampling} onChange={(event) => {
              const value = event.target.value as PreviewSampling; setSampling(value);
              try { localStorage.setItem("stronghold.preview-sampling", value); } catch { /* Keep this session's choice. */ }
            }}>
            <option value="auto">Auto preview</option><option value="pixels">Crisp pixels</option><option value="smooth">Smooth preview</option>
          </select>
          <button type="button"
            disabled={!revision}
            className={grid ? "active" : ""}
            title="Toggle preview grid"
            onClick={() => setGrid(!grid)}
          >
            <Grid2X2 size={16} />
          </button>
          {onHighlight && (
            <button type="button"
              className={drawing ? "active" : ""}
              disabled={!revision || disabled}
              onClick={() => {
                setMode("single");
                setDrawing(!drawing);
              }}
            >
              <Pencil size={15} />
              Highlight region
            </button>
          )}
        </div>
      </div>
      {grid && <div className="preview-grid-settings" role="group" aria-label="Preview grid calibration">
        <label>Cell size (px)<input type="number" aria-label="Preview grid cell size" min="1" max="4096" value={gridConfig.cell}
          onChange={(event) => changeGrid({ cell: event.target.valueAsNumber })} /></label>
        <label>Origin X<input type="number" aria-label="Preview grid origin X" value={gridConfig.x}
          onChange={(event) => changeGrid({ x: event.target.valueAsNumber })} /></label>
        <label>Origin Y<input type="number" aria-label="Preview grid origin Y" value={gridConfig.y}
          onChange={(event) => changeGrid({ y: event.target.valueAsNumber })} /></label>
        <button type="button" className="quiet" onClick={() => changeGrid({ ...DEFAULT_PREVIEW_GRID, cell: connectedSheet ? 64 : 32 })}>Reset overlay</button>
        <small>Manual overlay for this drawing. Align it to the artwork; it does not enforce or certify the generated world grid.</small>
      </div>}
      <div className={"canvas-box " + (drawing ? "drawing" : "")} ref={box}>
        <canvas
          ref={canvas}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={() => {
            drag.current = null;
            points.current = [];
            redraw.current();
          }}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Artwork canvas"
        />
        {(!revision || loadError) && (
          <div className="viewer-empty">
            <Pencil size={32} />
            <h3>
              {loadError ? "Image unavailable" : "A new scene starts here"}
            </h3>
            <p>
              {loadError ||
                "Describe your scene, then generate its first image or import a PNG."}
            </p>
          </div>
        )}
        {drawing && (
          <div className="canvas-hint">
            Trace a region, then release to choose an action. Esc cancels.
          </div>
        )}
        {mode === "side" && (
          <>
            <span className="pane-label left">{comparisonLabels?.a || "PARENT"}</span>
            <span className="pane-label right">{comparisonLabels?.b || "SELECTED VERSION"}</span>
          </>
        )}
        {mode === "wipe" && (
          <span className="canvas-hint">
            {comparisonLabels ? "Drag to reveal A or B" : "Drag to reveal the parent or selected version"}
          </span>
        )}
        {mode === "repeat" && <span className="canvas-hint">3 × 3 repeat · inspect the horizontal and vertical joins</span>}
        {mode === "connections" && <span className="canvas-hint">{wallSheet ? "Connected wall tiles · inspect straights, square corners, junctions and end caps" : "Connected path tiles · inspect straights, corners, junctions and ends"}</span>}
      </div>
      {revision && (
        <div className="viewer-footer">
          <span>{`${revision.width} × ${revision.height} PNG`}</span>
          <span>Scroll to zoom · Space or middle-drag to pan</span>
        </div>
      )}
    </div>
  );
}
