import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { spatialApi } from "../../api/spatial";
import { Button } from "../common/Button";
import type {
  SpatialScene,
  SpatialSceneObservation,
  SpatialSceneObservationsResponse,
} from "./spatialViewerTypes";

declare global {
  interface Window {
    pannellum?: {
      viewer(container: HTMLElement, config: Record<string, unknown>): PannellumViewerInstance;
    };
  }
}

interface PannellumViewerInstance {
  getYaw(): number;
  getPitch(): number;
  getHfov(): number;
  lookAt(pitch: number, yaw: number, hfov?: number, animated?: boolean | number): void;
  mouseEventToCoords(event: MouseEvent): [number, number];
  on(event: string, listener: (arg?: unknown) => void): void;
  resize(): void;
  destroy(): void;
}

const CUBEMAP_FACES: Array<"f" | "r" | "b" | "l" | "u" | "d"> = ["f", "r", "b", "l", "u", "d"];
const FACE_BASES: Record<"f" | "r" | "b" | "l" | "u" | "d", [[number, number, number], [number, number, number], [number, number, number]]> = {
  f: [[0, 0, 1], [1, 0, 0], [0, -1, 0]],
  r: [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  b: [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
  l: [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  u: [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
  d: [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
};
const RAD = Math.PI / 180;

function dotVec(a: readonly number[], b: readonly number[]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function faceRay(face: "f" | "r" | "b" | "l" | "u" | "d", [u, v]: [number, number], [width, height]: [number, number]): [number, number, number] {
  const [normal, right, down] = FACE_BASES[face];
  return [
    normal[0] + ((2 * u) / width - 1) * right[0] + ((2 * v) / height - 1) * down[0],
    normal[1] + ((2 * u) / width - 1) * right[1] + ((2 * v) / height - 1) * down[1],
    normal[2] + ((2 * u) / width - 1) * right[2] + ((2 * v) / height - 1) * down[2],
  ];
}

export function computeObservationAngles(observation: SpatialSceneObservation): [number, number] {
  const [x, y, z] = faceRay(observation.face, observation.anchor_px, observation.size_px);
  return [Math.atan2(y, Math.hypot(x, z)) / RAD, Math.atan2(x, z) / RAD];
}

let pannellumPromise: Promise<void> | null = null;

function ensurePannellumLoaded(): Promise<void> {
  if (typeof window !== "undefined" && window.pannellum) return Promise.resolve();
  if (pannellumPromise) return pannellumPromise;

  pannellumPromise = new Promise<void>((resolve, reject) => {
    if (!document.querySelector('link[data-spatial-pannellum="1"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "/vendor/spatial/pannellum.css";
      link.dataset.spatialPannellum = "1";
      document.head.append(link);
    }

    const script = document.createElement("script");
    script.src = "/vendor/spatial/pannellum.js";
    script.async = true;
    const fail = () => {
      globalThis.clearTimeout(timeout);
      script.remove();
      pannellumPromise = null;
      reject(new Error("Pannellum viewer library could not load."));
    };
    const timeout = globalThis.setTimeout(fail, 15_000);
    script.onerror = fail;
    script.onload = () => {
      globalThis.clearTimeout(timeout);
      if (window.pannellum) resolve();
      else fail();
    };
    document.head.append(script);
  });

  return pannellumPromise;
}

interface AnnotationOverlayController {
  set(data: SpatialSceneObservationsResponse, selectedTreeId: string | null, options: { enabled: boolean; labels: boolean; opacity: number }): void;
  destroy(): void;
}

function attachPanoramaAnnotationLayer(
  container: HTMLElement,
  viewer: PannellumViewerInstance,
  onSelect: (treeId: string) => void,
): AnnotationOverlayController {
  const layer = document.createElement("div");
  const canvas = document.createElement("canvas");
  layer.className = "spatial-panorama-annotations";
  layer.append(canvas);
  container.append(layer);

  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false });
  if (!gl) {
    layer.remove();
    throw new Error("Panorama overlays require WebGL support.");
  }

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Unable to allocate WebGL shader.");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || "WebGL shader compile failed.");
    }
    return shader;
  };

  const program = gl.createProgram();
  if (!program) throw new Error("Unable to create WebGL overlay program.");
  const vertex = compile(
    gl.VERTEX_SHADER,
    `attribute vec2 corner;
     varying vec2 screen;
     void main() { screen = corner; gl_Position = vec4(corner, 0., 1.); }`,
  );
  const fragment = compile(
    gl.FRAGMENT_SHADER,
    `precision highp float;
     varying vec2 screen;
     uniform samplerCube overlays;
     uniform vec3 forward, right, up;
     uniform vec2 halfFov;
     void main() {
       gl_FragColor = textureCube(overlays, forward + screen.x * halfFov.x * right + screen.y * halfFov.y * up);
     }`,
  );
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || "WebGL overlay link failed.");
  }
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(program);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const positionAttr = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(positionAttr);
  gl.vertexAttribPointer(positionAttr, 2, gl.FLOAT, false, 0, 0);

  const uForward = gl.getUniformLocation(program, "forward");
  const uRight = gl.getUniformLocation(program, "right");
  const uUp = gl.getUniformLocation(program, "up");
  const uHalfFov = gl.getUniformLocation(program, "halfFov");

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  const glTargets: Record<"f" | "r" | "b" | "l" | "u" | "d", number> = {
    f: gl.TEXTURE_CUBE_MAP_POSITIVE_Z,
    r: gl.TEXTURE_CUBE_MAP_POSITIVE_X,
    b: gl.TEXTURE_CUBE_MAP_NEGATIVE_Z,
    l: gl.TEXTURE_CUBE_MAP_NEGATIVE_X,
    u: gl.TEXTURE_CUBE_MAP_POSITIVE_Y,
    d: gl.TEXTURE_CUBE_MAP_NEGATIVE_Y,
  };

  const tile = document.createElement("canvas");
  tile.width = 512;
  tile.height = 512;
  const ctx = tile.getContext("2d");

  let markers: Array<{ button: HTMLButtonElement; ray: [number, number, number] }> = [];
  let currentObservations: SpatialSceneObservation[] = [];
  let cellPx = 8;
  let enabled = true;
  let labels = true;
  let opacity = 0.5;
  let frameId = 0;
  let lastViewKey: string | null = null;
  let pointerStart: [number, number] | null = null;

  const computeBasis = () => {
    const yaw = viewer.getYaw() * RAD;
    const pitch = viewer.getPitch() * RAD;
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    const sp = Math.sin(pitch);
    const cp = Math.cos(pitch);
    const width = layer.clientWidth;
    const height = layer.clientHeight;
    const horizontal = Math.tan((viewer.getHfov() * RAD) / 2);
    return {
      width,
      height,
      horizontal,
      vertical: (horizontal * height) / Math.max(width, 1),
      forward: [sy * cp, sp, cy * cp] as const,
      right: [cy, 0, -sy] as const,
      up: [-sy * sp, cp, -cy * sp] as const,
    };
  };

  const drawFrame = () => {
    frameId = requestAnimationFrame(drawFrame);
    if (!enabled || !layer.clientWidth || !layer.clientHeight) return;
    const view = computeBasis();
    const viewKey = JSON.stringify(view);
    if (viewKey === lastViewKey) return;
    lastViewKey = viewKey;

    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(view.width * scale);
    const h = Math.round(view.height * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform3fv(uForward, view.forward);
    gl.uniform3fv(uRight, view.right);
    gl.uniform3fv(uUp, view.up);
    gl.uniform2f(uHalfFov, view.horizontal, view.vertical);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const visible: Array<{ button: HTMLButtonElement; x: number; y: number; centerDistance: number }> = [];
    for (const { button, ray } of markers) {
      const depth = dotVec(ray, view.forward);
      if (!labels || depth <= 0) {
        button.hidden = true;
        continue;
      }
      const x = 0.5 + dotVec(ray, view.right) / (2 * depth * view.horizontal);
      const y = 0.5 - dotVec(ray, view.up) / (2 * depth * view.vertical);
      const edge = Math.max(0.06, 56 / view.width);
      if (x >= edge && x <= 1 - edge && y >= 0.07 && y <= 0.91) {
        visible.push({ button, x, y, centerDistance: Math.hypot(x - 0.5, y - 0.5) });
      } else {
        button.hidden = true;
      }
    }
    visible.sort(
      (a, b) =>
        Number(b.button.dataset.treeId === layer.dataset.selectedTree) -
          Number(a.button.dataset.treeId === layer.dataset.selectedTree) ||
        a.centerDistance - b.centerDistance,
    );
    const placed: typeof visible = [];
    for (const item of visible) {
      const { button, x, y } = item;
      button.hidden = placed.some(
        (other) =>
          other.button.dataset.treeId === button.dataset.treeId ||
          (Math.abs(other.x - x) * view.width < 108 && Math.abs(other.y - y) * view.height < 34),
      );
      if (button.hidden) continue;
      button.style.left = `${x * 100}%`;
      button.style.top = `${y * 100}%`;
      placed.push(item);
    }
  };

  const set: AnnotationOverlayController["set"] = (data, selectedTreeId, options) => {
    const sameData = currentObservations === data.observations && layer.dataset.selectedTree === (selectedTreeId || "");
    if (enabled !== options.enabled || labels !== options.labels) lastViewKey = null;
    enabled = options.enabled;
    labels = options.labels;
    opacity = options.opacity;
    layer.hidden = !enabled;
    canvas.style.opacity = String(opacity);
    if (sameData) return;

    currentObservations = data.observations;
    cellPx = Number(data.method?.depth_cell_px ?? 8);
    layer.dataset.selectedTree = selectedTreeId || "";
    lastViewKey = null;

    const ordered = [...currentObservations].sort(
      (a, b) => Number(a.tree_id === selectedTreeId) - Number(b.tree_id === selectedTreeId),
    );
    for (const face of CUBEMAP_FACES) {
      if (ctx) {
        ctx.clearRect(0, 0, tile.width, tile.height);
        for (const observation of ordered.filter((item) => item.face === face)) {
          const sx = (cellPx * tile.width) / observation.size_px[0];
          const sy = (cellPx * tile.height) / observation.size_px[1];
          ctx.fillStyle = observation.color;
          ctx.globalAlpha = !selectedTreeId || selectedTreeId === observation.tree_id ? 1 : 0.4;
          for (const [row, start, end] of observation.runs) {
            ctx.fillRect(start * sx, row * sy, (end - start) * sx, sy);
          }
        }
      }
      gl.texImage2D(glTargets[face], 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tile);
    }

    for (const marker of markers) marker.button.remove();
    markers = ordered.map((observation) => {
      const button = document.createElement("button");
      button.className = "spatial-panorama-tree-label";
      button.type = "button";
      button.hidden = true;
      button.dataset.treeId = observation.tree_id;
      button.textContent = `Tree ${observation.tree_id.slice(-6)}`;
      button.setAttribute("aria-label", `Select ${observation.tree_id}`);
      button.setAttribute("aria-pressed", String(observation.tree_id === selectedTreeId));
      button.style.setProperty("--tree-color", observation.color);
      button.onpointerdown = (e) => e.stopPropagation();
      button.onmousedown = (e) => e.stopPropagation();
      button.onclick = () => onSelect(observation.tree_id);
      layer.append(button);
      return { button, ray: faceRay(observation.face, observation.anchor_px, observation.size_px) };
    });
  };

  const onPointerDown = (event: PointerEvent) => {
    pointerStart = [event.clientX, event.clientY];
  };

  const onClick = (event: MouseEvent) => {
    if (!enabled || opacity <= 0 || !pointerStart) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, .pnlm-hotspot") || Math.hypot(event.clientX - pointerStart[0], event.clientY - pointerStart[1]) > 5) {
      return;
    }
    const [pitchDeg, yawDeg] = viewer.mouseEventToCoords(event);
    const pitch = pitchDeg * RAD;
    const yaw = yawDeg * RAD;
    const direction = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const face = CUBEMAP_FACES.reduce((best, candidate) =>
      dotVec(direction, FACE_BASES[candidate][0]) >= dotVec(direction, FACE_BASES[best][0]) ? candidate : best,
    );
    const [normal, right, down] = FACE_BASES[face];
    const depth = dotVec(direction, normal);
    for (const observation of currentObservations.filter((item) => item.face === face)) {
      const u = (0.5 + (0.5 * dotVec(direction, right)) / depth) * observation.size_px[0];
      const v = (0.5 + (0.5 * dotVec(direction, down)) / depth) * observation.size_px[1];
      const col = Math.floor(u / cellPx);
      const row = Math.floor(v / cellPx);
      if (observation.runs.some(([y, start, end]) => row === y && start <= col && col < end)) {
        onSelect(observation.tree_id);
        return;
      }
    }
  };

  container.addEventListener("pointerdown", onPointerDown);
  container.addEventListener("click", onClick);
  frameId = requestAnimationFrame(drawFrame);

  return {
    set,
    destroy() {
      cancelAnimationFrame(frameId);
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("click", onClick);
      gl.deleteTexture(texture);
      gl.deleteBuffer(quad);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      layer.remove();
    },
  };
}

interface SpatialPanoramaViewerProps {
  sensorDatasetId: string;
  scenes: SpatialScene[];
  sceneIndex: number;
  selectedTreeId: string | null;
  focusRequestKey: number;
  visible: boolean;
  onSceneIndexChange: (index: number) => void;
  onSelectTree: (treeId: string, openPointCloud?: boolean) => void;
}

export function SpatialPanoramaViewer({
  sensorDatasetId,
  scenes,
  sceneIndex,
  selectedTreeId,
  focusRequestKey,
  visible,
  onSceneIndexChange,
  onSelectTree,
}: SpatialPanoramaViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<PannellumViewerInstance | null>(null);
  const overlayRef = useRef<AnnotationOverlayController | null>(null);
  const blobUrlsRef = useRef<string[]>([]);
  const onSelectTreeRef = useRef(onSelectTree);
  useEffect(() => {
    onSelectTreeRef.current = onSelectTree;
  }, [onSelectTree]);

  const [state, setState] = useState<"loading" | "ready" | "error" | "empty">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [overlayEnabled, setOverlayEnabled] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [overlayOpacity, setOverlayOpacity] = useState(50);
  const [observations, setObservations] = useState<SpatialSceneObservationsResponse>({ scene_id: "", observations: [] });
  const [overlayStatus, setOverlayStatus] = useState("Loading tree overlays...");
  const [retrySeed, setRetrySeed] = useState(0);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  const activeScene = scenes[sceneIndex];

  const loadSceneObservations = useCallback(async (sceneId: string) => {
    setOverlayStatus("Loading tree observations...");
    try {
      const data = await spatialApi.getSceneObservations(sensorDatasetId, sceneId);
      setObservations(data);
      const count = new Set(data.observations.map((o) => o.tree_id)).size;
      setOverlayStatus(count ? `${count} ${count === 1 ? "tree" : "trees"} with geometric support in this scene.` : "No supported tree overlays in this scene.");
    } catch {
      setObservations({ scene_id: sceneId, observations: [] });
      setOverlayStatus("Tree overlays could not load for this scene.");
    }
  }, [sensorDatasetId]);

  useEffect(() => {
    if (!scenes.length) return;
    let cancelled = false;
    const createdThumbs: string[] = [];

    const loadAllThumbs = async () => {
      for (const scene of scenes) {
        if (cancelled) break;
        try {
          const url = await spatialApi.fetchAssetBlobUrl(sensorDatasetId, scene.cubemap.f);
          if (cancelled) {
            URL.revokeObjectURL(url);
            break;
          }
          createdThumbs.push(url);
          setThumbs((prev) => ({ ...prev, [scene.scene_id]: url }));
        } catch {
          // Non-fatal thumbnail error
        }
      }
    };

    void loadAllThumbs();
    return () => {
      cancelled = true;
      createdThumbs.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [sensorDatasetId, scenes]);

  useEffect(() => {
    const container = containerRef.current;
    if (!scenes.length || !activeScene || !container) {
      setState(scenes.length ? "loading" : "empty");
      return;
    }

    let cancelled = false;
    setState("loading");
    setErrorMessage("");
    overlayRef.current?.destroy();
    overlayRef.current = null;
    viewerRef.current?.destroy();
    viewerRef.current = null;
    blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    blobUrlsRef.current = [];

    const startPanorama = async () => {
      try {
        await ensurePannellumLoaded();
        const faceUrls = await Promise.all(
          CUBEMAP_FACES.map((face) => spatialApi.fetchAssetBlobUrl(sensorDatasetId, activeScene.cubemap[face])),
        );
        if (cancelled) {
          faceUrls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        blobUrlsRef.current = faceUrls;

        const nearby = (activeScene.nearby_scenes ?? []).filter((near) =>
          scenes.some((candidate) => candidate.scene_id === near.scene_id),
        );

        const viewer = window.pannellum?.viewer(container, {
          type: "cubemap",
          cubeMap: faceUrls,
          autoLoad: true,
          showFullscreenCtrl: false,
          showOrientationCtrl: false,
          hotSpots: nearby.map((near, i) => ({
            pitch: -18,
            yaw: -130 + i * 70,
            type: "info",
            text: `Nearby scene · ${near.distance_m.toFixed(1)} m`,
            clickHandlerFunc: () => {
              const targetIdx = scenes.findIndex((s) => s.scene_id === near.scene_id);
              if (targetIdx >= 0) onSceneIndexChange(targetIdx);
            },
          })),
        });
        if (!viewer) throw new Error("Pannellum viewer failed to initialize.");
        viewerRef.current = viewer;

        viewer.on("load", () => {
          if (cancelled) return;
          setState("ready");
          try {
            overlayRef.current = attachPanoramaAnnotationLayer(container, viewer, (treeId) => {
              onSelectTreeRef.current(treeId, true);
            });
          } catch (err) {
            setOverlayStatus(err instanceof Error ? err.message : "Overlay layer unavailable.");
          }
        });

        viewer.on("error", (details) => {
          if (cancelled) return;
          setState("error");
          setErrorMessage(typeof details === "string" && details.trim() ? details : "Panorama rendering failed.");
        });

        void loadSceneObservations(activeScene.scene_id);
      } catch (err) {
        if (cancelled) return;
        setState("error");
        setErrorMessage(err instanceof Error ? err.message : "Unable to load panorama cubemap.");
      }
    };

    void startPanorama();

    return () => {
      cancelled = true;
      overlayRef.current?.destroy();
      overlayRef.current = null;
      viewerRef.current?.destroy();
      viewerRef.current = null;
      blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobUrlsRef.current = [];
    };
  }, [activeScene, loadSceneObservations, onSceneIndexChange, retrySeed, scenes, sensorDatasetId]);

  useEffect(() => {
    overlayRef.current?.set(observations, selectedTreeId, {
      enabled: overlayEnabled,
      labels: showLabels,
      opacity: overlayOpacity / 100,
    });
  }, [observations, selectedTreeId, overlayEnabled, showLabels, overlayOpacity]);

  useEffect(() => {
    if (!visible) return;
    viewerRef.current?.resize();
    if (!selectedTreeId || !viewerRef.current) return;
    const matches = observations.observations.filter((obs) => obs.tree_id === selectedTreeId);
    if (!matches.length) return;
    matches.sort((a, b) => b.confidence.visible_support - a.confidence.visible_support);
    const [pitch, yaw] = computeObservationAngles(matches[0]);
    viewerRef.current.lookAt(pitch, yaw, viewerRef.current.getHfov(), false);
  }, [focusRequestKey, observations, selectedTreeId, visible]);

  const selectedObsLabel = useMemo(() => {
    if (!selectedTreeId) return overlayStatus;
    const match = observations.observations.find((item) => item.tree_id === selectedTreeId);
    if (!match) return `Tree ${selectedTreeId.slice(-6)} has no supported overlay in this scene.`;
    return `Tree ${selectedTreeId.slice(-6)} · ${match.confidence.mode === "mask_and_surface" ? "mask + E57 support" : "E57 surface support"}`;
  }, [observations, overlayStatus, selectedTreeId]);

  return (
    <div>
      <div className="spatial-scene-controls">
        <div className="spatial-scene-nav">
          <Button
            size="icon"
            variant="outline"
            aria-label="Previous scene"
            icon={<ChevronLeft size={16} aria-hidden="true" />}
            disabled={!scenes.length}
            onClick={() => onSceneIndexChange((sceneIndex - 1 + scenes.length) % scenes.length)}
          />
          <select
            aria-label="Panorama scene selector"
            className="an-field-select"
            value={sceneIndex}
            disabled={!scenes.length}
            onChange={(e) => onSceneIndexChange(Number(e.target.value))}
          >
            {scenes.map((scene, idx) => (
              <option key={scene.scene_id} value={idx}>
                {scene.scan_name} ({idx + 1}/{scenes.length})
              </option>
            ))}
          </select>
          <Button
            size="icon"
            variant="outline"
            aria-label="Next scene"
            icon={<ChevronRight size={16} aria-hidden="true" />}
            disabled={!scenes.length}
            onClick={() => onSceneIndexChange((sceneIndex + 1) % scenes.length)}
          />
        </div>

        <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem" }}>
          <input type="checkbox" checked={overlayEnabled} onChange={(e) => setOverlayEnabled(e.target.checked)} />
          Tree overlays
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem" }}>
          <input type="checkbox" checked={showLabels} disabled={!overlayEnabled} onChange={(e) => setShowLabels(e.target.checked)} />
          Labels
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.8rem" }}>
          Opacity
          <input
            type="range"
            min={0}
            max={100}
            value={overlayOpacity}
            disabled={!overlayEnabled}
            onChange={(e) => setOverlayOpacity(Number(e.target.value))}
          />
          <span>{overlayOpacity}%</span>
        </label>

        <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginLeft: "auto" }}>
          {selectedObsLabel}
        </span>
      </div>

      <div className="spatial-viewport" data-testid="e57-panorama" data-state={state}>
        <div ref={containerRef} className="spatial-panorama-mount" />
        {state !== "ready" && (
          <div className="spatial-viewport-overlay" role="status">
            {state === "empty" ? (
              <p>Choose Point cloud to inspect datasets without panoramas.</p>
            ) : state === "error" ? (
              <>
                <p>{errorMessage || "Could not load panorama scene."}</p>
                <Button size="sm" onClick={() => setRetrySeed((v) => v + 1)}>Retry panorama</Button>
              </>
            ) : (
              <p>Loading panorama…</p>
            )}
          </div>
        )}
      </div>

      {scenes.length > 0 && (
        <div className="spatial-thumbs-strip" aria-label="Panorama scene thumbnails">
          {scenes.map((scene, idx) => (
            <button
              key={scene.scene_id}
              type="button"
              className="spatial-thumb-btn"
              aria-pressed={idx === sceneIndex}
              aria-label={`Open ${scene.scan_name}`}
              onClick={() => onSceneIndexChange(idx)}
            >
              {thumbs[scene.scene_id] ? <img alt="" src={thumbs[scene.scene_id]} /> : null}
              <span className="spatial-thumb-caption">{scene.scan_name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
