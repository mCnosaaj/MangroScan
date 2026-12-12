import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js";
import { spatialApi } from "../../api/spatial";
import { Button } from "../common/Button";
import type {
  SpatialPointCloudManifest,
  SpatialTreeInstancePreview,
  SpatialTreeRecord,
} from "./spatialViewerTypes";

const BACKGROUND_COLOR = 0x101510;

interface SpatialPointCloudViewerProps {
  sensorDatasetId: string;
  manifest: SpatialPointCloudManifest | null;
  instances: SpatialTreeInstancePreview[];
  selectedTree: SpatialTreeRecord | null;
  visible: boolean;
  onTreeSelect: (treeId: string) => void;
  onPickPoint?: (point: [number, number, number]) => void;
}

interface MeasurementOverlayItem {
  line: THREE.Line;
  label: HTMLDivElement;
  anchor: THREE.Vector3;
}

export function SpatialPointCloudViewer({
  sensorDatasetId,
  manifest,
  instances,
  selectedTree,
  visible,
  onTreeSelect,
  onPickPoint,
}: SpatialPointCloudViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onTreeSelectRef = useRef(onTreeSelect);
  const onPickPointRef = useRef(onPickPoint);
  const instancesRef = useRef(instances);
  const selectedTreeRef = useRef(selectedTree);

  useEffect(() => {
    onTreeSelectRef.current = onTreeSelect;
    onPickPointRef.current = onPickPoint;
    instancesRef.current = instances;
    selectedTreeRef.current = selectedTree;
  }, [onTreeSelect, onPickPoint, instances, selectedTree]);

  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [retrySeed, setRetrySeed] = useState(0);

  const runtimeRef = useRef<{
    setInstances: (items: SpatialTreeInstancePreview[]) => void;
    highlight: (tree: SpatialTreeRecord | null) => void;
    resize: () => void;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!visible || !manifest || !container) return;
    if (runtimeRef.current) {
      runtimeRef.current.resize();
      return;
    }

    let cancelled = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let geometry: THREE.BufferGeometry | null = null;
    let pointsMaterial: THREE.PointsMaterial | null = null;
    let controls: OrbitControls | null = null;
    let observer: ResizeObserver | null = null;
    let highlightPoints: THREE.Points | null = null;
    let instanceObjects: THREE.Points[] = [];
    let instanceByTree = new Map<string, THREE.Points>();
    const measurements: MeasurementOverlayItem[] = [];

    const init = async () => {
      setStatus("loading");
      setErrorMessage("");
      try {
        const buffer = await spatialApi.fetchAssetArrayBuffer(sensorDatasetId, manifest.asset);
        if (cancelled) return;

        const loader = new PLYLoader();
        loader.setCustomPropertyNameMapping({ scanId: ["scan_id"] });
        geometry = loader.parse(buffer);
        const position = geometry.getAttribute("position");
        if (!position?.count || position.count !== manifest.point_count || !geometry.hasAttribute("color")) {
          throw new Error("The point cloud count or RGB attributes do not match the manifest.");
        }
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();

        renderer = new THREE.WebGLRenderer({ antialias: true });
        const verticalAxis = manifest.vertical_axis_index ?? 2;
        const upSign = manifest.vertical_direction_sign ?? 1;

        const world = new THREE.Scene();
        world.background = new THREE.Color(BACKGROUND_COLOR);
        const camera = new THREE.PerspectiveCamera(48, 1, 0.05, 1000);
        camera.up.set(0, 0, 0).setComponent(verticalAxis, upSign);

        pointsMaterial = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true });
        const points = new THREE.Points(geometry, pointsMaterial);
        world.add(points);

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        container.append(renderer.domElement);
        controls = new OrbitControls(camera, renderer.domElement);

        const scanIdAttr = geometry.getAttribute("scanId");
        const viewDirection = new THREE.Vector3(1, -1, 0).addScaledVector(camera.up, 0.7);
        let needsInitialFrame = true;

        const renderScene = () => {
          if (!renderer || !container.clientWidth || !container.clientHeight) return;
          renderer.render(world, camera);
          for (const { anchor, label } of measurements) {
            const projected = anchor.clone().project(camera);
            label.hidden = Math.abs(projected.x) > 0.78 || Math.abs(projected.y) > 0.95 || Math.abs(projected.z) > 1;
            label.style.left = `${(projected.x + 1) * 50}%`;
            label.style.top = `${(1 - projected.y) * 50}%`;
          }
        };

        const frameBounds = (bounds: THREE.Box3 | null, isSelection = false) => {
          if (!bounds) return;
          const sphere = bounds.getBoundingSphere(new THREE.Sphere());
          const verticalFov = THREE.MathUtils.degToRad(camera.fov / 2);
          const horizontalFov = Math.atan(Math.tan(verticalFov) * camera.aspect);
          const distance = Math.max(0.5, sphere.radius / Math.sin(Math.min(verticalFov, horizontalFov)));
          const dir = isSelection ? camera.position.clone().sub(controls!.target) : viewDirection.clone();
          dir.normalize();
          camera.position.copy(sphere.center).addScaledVector(dir, distance * 1.1);
          camera.near = Math.max(0.01, distance / 1000);
          camera.far = Math.max(distance * 10, (geometry?.boundingSphere?.radius ?? 50) * 10);
          camera.updateProjectionMatrix();
          controls?.target.copy(sphere.center);
          controls?.update();
          renderScene();
        };

        const resize = () => {
          const width = container.clientWidth;
          const height = container.clientHeight;
          if (!width || !height || !renderer) return;
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
          renderer.setSize(width, height);
          if (needsInitialFrame) {
            needsInitialFrame = false;
            frameBounds(geometry?.boundingBox ?? null, false);
          } else {
            renderScene();
          }
        };

        const boundsFrom = (min: [number, number, number], max: [number, number, number]) =>
          new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));

        const showMeasurements = (tree: SpatialTreeRecord | null) => {
          for (const { line, label } of measurements.splice(0)) {
            world.remove(line);
            line.geometry.dispose();
            (line.material as THREE.Material).dispose();
            label.remove();
          }
          if (!tree) return;

          const annotate = (vertices: THREE.Vector3[], anchor: THREE.Vector3, text: string, color: number) => {
            const line = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(vertices),
              new THREE.LineBasicMaterial({ color, depthTest: false }),
            );
            line.renderOrder = 3;
            world.add(line);
            const label = document.createElement("div");
            label.className = "spatial-metric-label";
            label.textContent = text;
            container.append(label);
            measurements.push({ line, label, anchor });
          };

          const height = tree.measurements?.height;
          if (
            height?.value_m != null &&
            height.vertical_direction_sign === upSign &&
            height.base_endpoint_m &&
            height.top_endpoint_m
          ) {
            const base = new THREE.Vector3(...height.base_endpoint_m);
            const top = new THREE.Vector3(...height.top_endpoint_m);
            const end = base.clone().setComponent(verticalAxis, top.getComponent(verticalAxis));
            const qualifier = height.status === "lower_bound" ? " (lower bound)" : "";
            annotate([base, end, top], base.clone().lerp(end, 0.5), `Height ${height.value_m} m${qualifier}`, 0xffffff);
          }

          const diameter = tree.measurements?.trunk_diameter;
          if (diameter?.value_m != null && diameter.center_m && diameter.radius_m) {
            const [axX, axY] = [0, 1, 2].filter((axis) => axis !== verticalAxis);
            const center = new THREE.Vector3(...diameter.center_m);
            const circle = Array.from({ length: 65 }, (_, step) => {
              const angle = (step * Math.PI) / 32;
              return center
                .clone()
                .setComponent(axX, center.getComponent(axX) + diameter.radius_m! * Math.cos(angle))
                .setComponent(axY, center.getComponent(axY) + diameter.radius_m! * Math.sin(angle));
            });
            annotate(
              circle,
              center,
              `Diameter ${diameter.value_m} m at ${diameter.measurement_height_above_local_base_m ?? "1.3"} m`,
              0x60d9ff,
            );
          }
        };

        const setInstances = (items: SpatialTreeInstancePreview[]) => {
          for (const obj of instanceObjects) {
            world.remove(obj);
            obj.geometry.dispose();
            (obj.material as THREE.Material).dispose();
          }
          instanceObjects = [];
          instanceByTree = new Map();

          for (const inst of items) {
            const coords: number[] = [];
            for (const index of inst.preview_point_indices) {
              if (index < 0 || index >= position.count) continue;
              coords.push(position.getX(index), position.getY(index), position.getZ(index));
            }
            const instGeom = new THREE.BufferGeometry();
            instGeom.setAttribute("position", new THREE.Float32BufferAttribute(coords, 3));
            const obj = new THREE.Points(
              instGeom,
              new THREE.PointsMaterial({
                color: inst.color,
                size: 3,
                sizeAttenuation: false,
                depthFunc: THREE.AlwaysDepth,
              }),
            );
            obj.renderOrder = 1;
            obj.userData.treeId = inst.tree_id;
            world.add(obj);
            instanceObjects.push(obj);
            instanceByTree.set(inst.tree_id, obj);
          }
          renderScene();
        };

        const highlight = (tree: SpatialTreeRecord | null) => {
          showMeasurements(tree);
          if (highlightPoints) {
            world.remove(highlightPoints);
            highlightPoints.geometry.dispose();
            (highlightPoints.material as THREE.Material).dispose();
            highlightPoints = null;
          }
          if (!tree) {
            renderScene();
            return;
          }

          const instance = instanceByTree.get(tree.tree_id);
          if (instance) {
            const mat = instance.material as THREE.PointsMaterial;
            highlightPoints = new THREE.Points(
              instance.geometry.clone(),
              new THREE.PointsMaterial({
                color: tree.display_color || mat.color,
                size: 5,
                sizeAttenuation: false,
                depthFunc: THREE.AlwaysDepth,
              }),
            );
          } else if (tree.selection?.bounds_min_m && tree.selection?.bounds_max_m) {
            const box = boundsFrom(tree.selection.bounds_min_m, tree.selection.bounds_max_m);
            const scanSet = tree.selection.scan_indices ? new Set(tree.selection.scan_indices) : null;
            const pickedCoords: number[] = [];
            const pt = new THREE.Vector3();
            for (let i = 0; i < position.count; i++) {
              if (scanSet && (!scanIdAttr || !scanSet.has(scanIdAttr.getX(i)))) continue;
              pt.fromBufferAttribute(position, i);
              if (box.containsPoint(pt)) pickedCoords.push(pt.x, pt.y, pt.z);
            }
            const selGeom = new THREE.BufferGeometry();
            selGeom.setAttribute("position", new THREE.Float32BufferAttribute(pickedCoords, 3));
            highlightPoints = new THREE.Points(
              selGeom,
              new THREE.PointsMaterial({
                color: tree.display_color || 0xffbf51,
                size: 5,
                sizeAttenuation: false,
                depthFunc: THREE.AlwaysDepth,
              }),
            );
          }

          if (highlightPoints) {
            highlightPoints.renderOrder = 2;
            world.add(highlightPoints);
          }

          const targetBounds = tree.measured_bounds_m
            ? boundsFrom(tree.measured_bounds_m[0], tree.measured_bounds_m[1])
            : geometry?.boundingBox ?? null;
          frameBounds(targetBounds, true);
        };

        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();
        let downXY: [number, number] | null = null;
        renderer.domElement.addEventListener("pointerdown", (e) => {
          downXY = [e.clientX, e.clientY];
        });
        renderer.domElement.addEventListener("click", (e) => {
          if (!downXY || Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]) > 5 || !renderer || !controls) return;
          const rect = renderer.domElement.getBoundingClientRect();
          mouse.set(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2);
          raycaster.params.Points.threshold = Math.max(0.02, (4 * camera.position.distanceTo(controls.target)) / rect.height);
          raycaster.setFromCamera(mouse, camera);

          const instHits = raycaster.intersectObjects(instanceObjects).sort(
            (a, b) => (a.distanceToRay ?? 0) - (b.distanceToRay ?? 0) || a.distance - b.distance,
          );
          if (instHits.length > 0) {
            const hit = instHits[0];
            const treeId = hit.object.userData.treeId as string | undefined;
            if (treeId) onTreeSelectRef.current(treeId);
            if (onPickPointRef.current && hit.index !== undefined) {
              const coords = (hit.object as THREE.Points).geometry.getAttribute("position");
              const v = new THREE.Vector3().fromBufferAttribute(coords, hit.index).toArray() as [number, number, number];
              onPickPointRef.current(v);
            }
            return;
          }

          if (highlightPoints) {
            const selHit = raycaster.intersectObject(highlightPoints)[0];
            if (selHit && selHit.index !== undefined && onPickPointRef.current) {
              const coords = highlightPoints.geometry.getAttribute("position");
              const v = new THREE.Vector3().fromBufferAttribute(coords, selHit.index).toArray() as [number, number, number];
              onPickPointRef.current(v);
              return;
            }
          }

          const ptHit = raycaster.intersectObject(points)[0];
          if (ptHit && ptHit.index !== undefined && onPickPointRef.current) {
            const v = new THREE.Vector3().fromBufferAttribute(position, ptHit.index).toArray() as [number, number, number];
            onPickPointRef.current(v);
          }
        });

        controls.addEventListener("change", renderScene);
        observer = new ResizeObserver(resize);
        observer.observe(container);

        runtimeRef.current = { setInstances, highlight, resize };
        setInstances(instancesRef.current);
        if (selectedTreeRef.current) highlight(selectedTreeRef.current);
        resize();
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(err instanceof Error ? err.message : "Could not render WebGL point cloud.");
      }
    };

    void init();

    return () => {
      cancelled = true;
      runtimeRef.current = null;
      observer?.disconnect();
      controls?.dispose();
      for (const { line, label } of measurements.splice(0)) {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
        label.remove();
      }
      for (const obj of instanceObjects) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
      if (highlightPoints) {
        highlightPoints.geometry.dispose();
        (highlightPoints.material as THREE.Material).dispose();
      }
      geometry?.dispose();
      pointsMaterial?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [manifest, retrySeed, sensorDatasetId, visible]);

  useEffect(() => {
    runtimeRef.current?.setInstances(instances);
  }, [instances]);

  useEffect(() => {
    runtimeRef.current?.highlight(selectedTree);
  }, [selectedTree]);

  return (
    <div className="spatial-viewport" data-testid="e57-point-cloud" data-state={status}>
      <div ref={containerRef} className="spatial-cloud-mount" />
      {status !== "ready" && (
        <div className="spatial-viewport-overlay" role="status">
          {status === "error" ? (
            <>
              <p>{errorMessage}</p>
              <Button size="sm" onClick={() => setRetrySeed((v) => v + 1)}>Retry point cloud</Button>
            </>
          ) : (
            <p>Loading point-cloud preview…</p>
          )}
        </div>
      )}
    </div>
  );
}
