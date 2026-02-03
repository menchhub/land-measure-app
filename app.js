import {
  SCHEMA_VERSION,
  buildCsvFromPoints,
  clampNumber,
  downloadBlob,
  formatArea,
  formatDistance,
  nowDisplay,
  nowIso
} from "./measure-utils.mjs";

const STORAGE_KEY = "land-measure-saved-v3";
const PREFS_KEY = "land-measure-prefs-v3";
const SYNC_KEY = "land-measure-sync-v1";
const ONBOARDING_KEY = "land-measure-onboarding-dismissed";

const ui = {
  menuToggleBtn: document.getElementById("menuToggleBtn"),
  sidePanel: document.getElementById("sidePanel"),
  paneButtons: Array.from(document.querySelectorAll(".pane-btn")),
  panes: Array.from(document.querySelectorAll(".pane")),

  installBtn: document.getElementById("installBtn"),
  onboarding: document.getElementById("onboarding"),
  dismissOnboardingBtn: document.getElementById("dismissOnboardingBtn"),

  manualModeBtn: document.getElementById("manualModeBtn"),
  drawModeBtn: document.getElementById("drawModeBtn"),
  undoBtn: document.getElementById("undoBtn"),
  clearBtn: document.getElementById("clearBtn"),
  closePolygonBtn: document.getElementById("closePolygonBtn"),
  selectAllBtn: document.getElementById("selectAllBtn"),
  clearSelectionBtn: document.getElementById("clearSelectionBtn"),
  nudgeStepInput: document.getElementById("nudgeStepInput"),
  scaleFactorInput: document.getElementById("scaleFactorInput"),
  rotateDegInput: document.getElementById("rotateDegInput"),
  nudgeNorthBtn: document.getElementById("nudgeNorthBtn"),
  nudgeSouthBtn: document.getElementById("nudgeSouthBtn"),
  nudgeWestBtn: document.getElementById("nudgeWestBtn"),
  nudgeEastBtn: document.getElementById("nudgeEastBtn"),
  rotateLeftBtn: document.getElementById("rotateLeftBtn"),
  rotateRightBtn: document.getElementById("rotateRightBtn"),
  scaleDownBtn: document.getElementById("scaleDownBtn"),
  scaleUpBtn: document.getElementById("scaleUpBtn"),

  polygonTypeSelect: document.getElementById("polygonTypeSelect"),
  simRadiusInput: document.getElementById("simRadiusInput"),
  simStepsInput: document.getElementById("simStepsInput"),
  applyTemplateBtn: document.getElementById("applyTemplateBtn"),
  stopSimulationBtn: document.getElementById("stopSimulationBtn"),

  startGpsBtn: document.getElementById("startGpsBtn"),
  stopGpsBtn: document.getElementById("stopGpsBtn"),
  routeFile: document.getElementById("routeFile"),

  plotCodeInput: document.getElementById("plotCodeInput"),
  generatePlotCodeBtn: document.getElementById("generatePlotCodeBtn"),
  findByCodeBtn: document.getElementById("findByCodeBtn"),
  plotNameInput: document.getElementById("plotNameInput"),
  ownerNameInput: document.getElementById("ownerNameInput"),
  notesInput: document.getElementById("notesInput"),

  areaOut: document.getElementById("areaOut"),
  perimeterOut: document.getElementById("perimeterOut"),
  pointsOut: document.getElementById("pointsOut"),
  updatedAtOut: document.getElementById("updatedAtOut"),

  saveNameInput: document.getElementById("saveNameInput"),
  saveMeasurementBtn: document.getElementById("saveMeasurementBtn"),
  savedList: document.getElementById("savedList"),
  loadSavedBtn: document.getElementById("loadSavedBtn"),
  deleteSavedBtn: document.getElementById("deleteSavedBtn"),

  syncEndpointInput: document.getElementById("syncEndpointInput"),
  syncTokenInput: document.getElementById("syncTokenInput"),
  pushSyncBtn: document.getElementById("pushSyncBtn"),
  pullSyncBtn: document.getElementById("pullSyncBtn"),

  exportPdfBtn: document.getElementById("exportPdfBtn"),
  exportImageBtn: document.getElementById("exportImageBtn"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  exportBackupJsonBtn: document.getElementById("exportBackupJsonBtn"),
  includeEditOverlaysExport: document.getElementById("includeEditOverlaysExport"),
  backupFile: document.getElementById("backupFile"),

  mapLayerSelect: document.getElementById("mapLayerSelect"),
  mapSearchInput: document.getElementById("mapSearchInput"),
  searchMapBtn: document.getElementById("searchMapBtn"),
  openStreetViewBtn: document.getElementById("openStreetViewBtn"),
  centerToUserBtn: document.getElementById("centerToUserBtn"),
  strokeColorInput: document.getElementById("strokeColorInput"),
  fillColorInput: document.getElementById("fillColorInput"),
  fillOpacityInput: document.getElementById("fillOpacityInput"),
  applyStyleBtn: document.getElementById("applyStyleBtn"),

  accuracyInput: document.getElementById("accuracyInput"),
  minDistanceInput: document.getElementById("minDistanceInput"),
  smoothingInput: document.getElementById("smoothingInput"),
  maxSpeedInput: document.getElementById("maxSpeedInput"),
  unitMode: document.getElementById("unitMode"),
  saveCalibrationBtn: document.getElementById("saveCalibrationBtn"),

  status: document.getElementById("status"),
  busyOverlay: document.getElementById("busyOverlay"),
  busyText: document.getElementById("busyText")
};

const map = L.map("map", { zoomControl: true });

const baseLayers = {
  Road: L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 20,
    attribution: "&copy; OpenStreetMap contributors",
    crossOrigin: true
  }),
  Satellite: L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      maxZoom: 19,
      attribution: "Tiles &copy; Esri",
      crossOrigin: true
    }
  ),
  Topographic: L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
    maxZoom: 17,
    attribution: "Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap",
    crossOrigin: true
  }),
  Light: L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    maxZoom: 20,
    attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
    crossOrigin: true
  })
};

baseLayers.Road.addTo(map);
L.control.layers(baseLayers, {}, { collapsed: true }).addTo(map);
L.control.scale({ imperial: true, metric: true }).addTo(map);

const state = {
  points: [],
  savedMeasurements: [],
  manualMode: false,
  drawMode: "add",
  selectedIndexes: new Set(),
  watchId: null,
  userMarker: null,
  currentLocationMarker: null,
  simTimer: null,
  deferredInstallPrompt: null,
  dragSession: null,
  currentBaseLayer: "Road",
  legendControl: null,
  style: {
    stroke: "#0b6bcb",
    fill: "#0b6bcb",
    fillOpacity: 0.18
  },
  prefs: {
    unitMode: "metric",
    maxAccuracyM: 18,
    minPointDistanceM: 1.5,
    smoothingAlpha: 0.35,
    maxSpeedMps: 8,
    includeEditOverlaysExport: false
  },
  gpsFilter: {
    smoothLat: null,
    smoothLng: null,
    lastTimestamp: null,
    lastAccepted: null
  },
  deviceId:
    localStorage.getItem("land-measure-device-id") ||
    `${Date.now()}-${Math.random().toString(16).slice(2)}`
};

localStorage.setItem("land-measure-device-id", state.deviceId);

const lineLayer = L.polyline([], { color: state.style.stroke, weight: 3 }).addTo(map);
const polygonLayer = L.polygon([], {
  color: state.style.stroke,
  weight: 2,
  fillColor: state.style.fill,
  fillOpacity: state.style.fillOpacity
}).addTo(map);
const vertexLayer = L.layerGroup().addTo(map);
const edgeInsertLayer = L.layerGroup().addTo(map);

function setStatus(text) {
  ui.status.textContent = text;
}

function setBusy(isBusy, text = "Working...") {
  ui.busyText.textContent = text;
  ui.busyOverlay.hidden = !isBusy;
}

function pointDistance(a, b) {
  return turf.distance(turf.point([a.lng, a.lat]), turf.point([b.lng, b.lat]), { units: "meters" });
}

function normalizePlotCode(value) {
  return (value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9\-]/g, "")
    .slice(0, 20);
}

function generatePlotCode() {
  const seed = normalizePlotCode(ui.plotNameInput.value).replace(/[^A-Z]/g, "").slice(0, 4) || "PLOT";
  const token = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${seed}-${token}`;
}

function getMeta() {
  return {
    plotCode: normalizePlotCode(ui.plotCodeInput.value) || generatePlotCode(),
    plotName: ui.plotNameInput.value.trim() || "Untitled Plot",
    ownerName: ui.ownerNameInput.value.trim(),
    notes: ui.notesInput.value.trim()
  };
}

function saveSyncConfig() {
  localStorage.setItem(
    SYNC_KEY,
    JSON.stringify({ endpoint: ui.syncEndpointInput.value.trim(), token: ui.syncTokenInput.value.trim() })
  );
}

function loadSyncConfig() {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (!raw) return;
    const cfg = JSON.parse(raw);
    ui.syncEndpointInput.value = cfg.endpoint || "";
    ui.syncTokenInput.value = cfg.token || "";
  } catch (_error) {
    setStatus("Could not load sync settings.");
  }
}

function applyPrefsToState() {
  state.prefs.unitMode = ui.unitMode.value;
  state.prefs.maxAccuracyM = clampNumber(ui.accuracyInput.value, 5, 100, 18);
  state.prefs.minPointDistanceM = clampNumber(ui.minDistanceInput.value, 0.5, 10, 1.5);
  state.prefs.smoothingAlpha = clampNumber(ui.smoothingInput.value, 0.05, 1, 0.35);
  state.prefs.maxSpeedMps = clampNumber(ui.maxSpeedInput.value, 2, 30, 8);
  state.prefs.includeEditOverlaysExport = Boolean(ui.includeEditOverlaysExport.checked);

  state.style.stroke = ui.strokeColorInput.value || "#0b6bcb";
  state.style.fill = ui.fillColorInput.value || "#0b6bcb";
  state.style.fillOpacity = clampNumber(ui.fillOpacityInput.value, 0.05, 0.8, 0.18);
  state.currentBaseLayer = ui.mapLayerSelect.value || "Road";
}

function savePrefs() {
  applyPrefsToState();
  localStorage.setItem(
    PREFS_KEY,
    JSON.stringify({
      ...state.prefs,
      plotCode: ui.plotCodeInput.value,
      plotName: ui.plotNameInput.value,
      ownerName: ui.ownerNameInput.value,
      notes: ui.notesInput.value,
      stroke: state.style.stroke,
      fill: state.style.fill,
      fillOpacity: state.style.fillOpacity,
      currentBaseLayer: state.currentBaseLayer
    })
  );
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return;
    const prefs = JSON.parse(raw);

    ui.unitMode.value = prefs.unitMode || "metric";
    ui.accuracyInput.value = String(clampNumber(prefs.maxAccuracyM, 5, 100, 18));
    ui.minDistanceInput.value = String(clampNumber(prefs.minPointDistanceM, 0.5, 10, 1.5));
    ui.smoothingInput.value = String(clampNumber(prefs.smoothingAlpha, 0.05, 1, 0.35));
    ui.maxSpeedInput.value = String(clampNumber(prefs.maxSpeedMps, 2, 30, 8));
    ui.includeEditOverlaysExport.checked = Boolean(prefs.includeEditOverlaysExport);

    ui.plotCodeInput.value = normalizePlotCode(prefs.plotCode || "");
    ui.plotNameInput.value = prefs.plotName || "";
    ui.ownerNameInput.value = prefs.ownerName || "";
    ui.notesInput.value = prefs.notes || "";

    ui.strokeColorInput.value = prefs.stroke || "#0b6bcb";
    ui.fillColorInput.value = prefs.fill || "#0b6bcb";
    ui.fillOpacityInput.value = String(clampNumber(prefs.fillOpacity, 0.05, 0.8, 0.18));
    ui.mapLayerSelect.value = prefs.currentBaseLayer || "Road";
  } catch (_error) {
    setStatus("Could not load preferences.");
  }
  applyPrefsToState();
}

function setBaseLayer(name) {
  if (!baseLayers[name] || state.currentBaseLayer === name) return;
  if (baseLayers[state.currentBaseLayer]) {
    map.removeLayer(baseLayers[state.currentBaseLayer]);
  }
  baseLayers[name].addTo(map);
  state.currentBaseLayer = name;
  ui.mapLayerSelect.value = name;
  updateLegend();
}

function toLatLngArray() {
  return state.points.map((p) => [p.lat, p.lng]);
}

function computeMetrics(points) {
  let perimeter = 0;
  for (let i = 1; i < points.length; i += 1) perimeter += pointDistance(points[i - 1], points[i]);
  if (points.length > 2) perimeter += pointDistance(points[points.length - 1], points[0]);

  let area = 0;
  if (points.length >= 3) {
    const ring = points.map((p) => [p.lng, p.lat]);
    ring.push([points[0].lng, points[0].lat]);
    area = turf.area(turf.polygon([ring]));
  }

  return { areaM2: area, perimeterM: perimeter };
}

function updatePolygonStyle() {
  lineLayer.setStyle({ color: state.style.stroke, weight: 3 });
  polygonLayer.setStyle({
    color: state.style.stroke,
    weight: 2,
    fillColor: state.style.fill,
    fillOpacity: state.style.fillOpacity
  });
  refreshVertexHandles();
  updateLegend();
}

function makeVertexIcon(selected = false) {
  const color = selected ? "#e67e00" : state.style.stroke;
  return L.divIcon({
    className: "",
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    html: `<div class="vertex-icon" style="box-shadow:0 0 0 2px ${color};background:${color};"></div>`
  });
}

function makeEdgeInsertIcon() {
  return L.divIcon({
    className: "",
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    html: `<div class="edge-insert-icon" style="border-color:${state.style.stroke}"></div>`
  });
}

function midpoint(a, b) {
  return {
    lat: (a.lat + b.lat) / 2,
    lng: (a.lng + b.lng) / 2
  };
}

function getSelectedIndexes() {
  return Array.from(state.selectedIndexes).filter((idx) => idx >= 0 && idx < state.points.length);
}

function ensureSelectionExists() {
  const indexes = getSelectedIndexes();
  if (!indexes.length) {
    setStatus("No points selected. Switch to Select mode and tap points.");
    return false;
  }
  return true;
}

function selectedCentroid(indexes) {
  const sum = indexes.reduce(
    (acc, idx) => {
      acc.lat += state.points[idx].lat;
      acc.lng += state.points[idx].lng;
      return acc;
    },
    { lat: 0, lng: 0 }
  );
  return { lat: sum.lat / indexes.length, lng: sum.lng / indexes.length };
}

function toLocalMeters(point, center) {
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((center.lat * Math.PI) / 180);
  return {
    x: (point.lng - center.lng) * metersPerDegLng,
    y: (point.lat - center.lat) * metersPerDegLat
  };
}

function fromLocalMeters(local, center) {
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((center.lat * Math.PI) / 180);
  return {
    lat: center.lat + local.y / metersPerDegLat,
    lng: center.lng + local.x / metersPerDegLng
  };
}

function moveSelectedByMeters(bearing, meters) {
  if (!ensureSelectionExists()) return;
  const indexes = getSelectedIndexes();
  indexes.forEach((idx) => {
    const p = state.points[idx];
    const moved = turf.destination(turf.point([p.lng, p.lat]), meters / 1000, bearing, {
      units: "kilometers"
    }).geometry.coordinates;
    state.points[idx] = { lat: moved[1], lng: moved[0] };
  });
  refreshShape();
  setStatus(`Moved ${indexes.length} selected points by ${meters.toFixed(1)}m.`);
}

function rotateSelectedByDegrees(degrees) {
  if (!ensureSelectionExists()) return;
  const indexes = getSelectedIndexes();
  const center = selectedCentroid(indexes);
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  indexes.forEach((idx) => {
    const local = toLocalMeters(state.points[idx], center);
    const rotated = {
      x: local.x * cos - local.y * sin,
      y: local.x * sin + local.y * cos
    };
    state.points[idx] = fromLocalMeters(rotated, center);
  });

  refreshShape();
  setStatus(`Rotated ${indexes.length} points by ${degrees.toFixed(1)}°.`);
}

function scaleSelected(factor) {
  if (!ensureSelectionExists()) return;
  const indexes = getSelectedIndexes();
  const center = selectedCentroid(indexes);

  indexes.forEach((idx) => {
    const local = toLocalMeters(state.points[idx], center);
    state.points[idx] = fromLocalMeters({ x: local.x * factor, y: local.y * factor }, center);
  });

  refreshShape();
  setStatus(`Scaled ${indexes.length} points by ${factor.toFixed(2)}x.`);
}

function refreshVertexHandles() {
  vertexLayer.clearLayers();
  edgeInsertLayer.clearLayers();

  state.points.forEach((point, idx) => {
    const isSelected = state.selectedIndexes.has(idx);
    const marker = L.marker([point.lat, point.lng], {
      icon: makeVertexIcon(isSelected),
      draggable: state.manualMode && (state.drawMode === "add" || state.drawMode === "select")
    });

    marker.on("dragstart", () => {
      map.dragging.disable();
      if (state.drawMode === "select") {
        if (!state.selectedIndexes.has(idx)) {
          state.selectedIndexes = new Set([idx]);
          refreshVertexHandles();
          updateLegend();
        }
        const indexes = getSelectedIndexes();
        state.dragSession = {
          anchorIdx: idx,
          anchorStart: { ...state.points[idx] },
          selectedStart: indexes.map((i) => ({ idx: i, point: { ...state.points[i] } }))
        };
      }
    });

    marker.on("drag", (event) => {
      const p = event.target.getLatLng();
      if (state.drawMode === "select" && state.dragSession) {
        const deltaLat = p.lat - state.dragSession.anchorStart.lat;
        const deltaLng = p.lng - state.dragSession.anchorStart.lng;
        state.dragSession.selectedStart.forEach((entry) => {
          state.points[entry.idx] = {
            lat: entry.point.lat + deltaLat,
            lng: entry.point.lng + deltaLng
          };
        });
      } else {
        state.points[idx] = { lat: p.lat, lng: p.lng };
      }
      updateGeometryAndMetrics(false);
    });

    marker.on("dragend", () => {
      map.dragging.enable();
      state.dragSession = null;
      refreshVertexHandles();
      setStatus(`Moved point ${idx + 1}.`);
    });

    marker.on("click", (event) => {
      if (event?.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
      if (state.manualMode && state.drawMode === "select") {
        if (state.selectedIndexes.has(idx)) {
          state.selectedIndexes.delete(idx);
        } else {
          state.selectedIndexes.add(idx);
        }
        refreshVertexHandles();
        updateLegend();
        setStatus(`${getSelectedIndexes().length} point(s) selected.`);
        return;
      }
      if (state.manualMode && state.drawMode === "erase") {
        state.points.splice(idx, 1);
        state.selectedIndexes = new Set(getSelectedIndexes());
        refreshShape();
        setStatus(`Removed point ${idx + 1}.`);
      }
    });

    marker.addTo(vertexLayer);
  });

  if (!state.manualMode || state.drawMode !== "add" || state.points.length < 2) {
    return;
  }

  for (let i = 0; i < state.points.length - 1; i += 1) {
    const start = state.points[i];
    const end = state.points[i + 1];
    const mid = midpoint(start, end);
    const insertMarker = L.marker([mid.lat, mid.lng], { icon: makeEdgeInsertIcon() });
    insertMarker.on("click", (event) => {
      if (event?.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
      state.points.splice(i + 1, 0, { lat: mid.lat, lng: mid.lng });
      refreshShape();
      setStatus(`Inserted point between ${i + 1} and ${i + 2}.`);
    });
    insertMarker.addTo(edgeInsertLayer);
  }

  if (state.points.length >= 3) {
    const lastIndex = state.points.length - 1;
    const start = state.points[lastIndex];
    const end = state.points[0];
    const mid = midpoint(start, end);
    const insertMarker = L.marker([mid.lat, mid.lng], { icon: makeEdgeInsertIcon() });
    insertMarker.on("click", (event) => {
      if (event?.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
      state.points.push({ lat: mid.lat, lng: mid.lng });
      refreshShape();
      setStatus(`Inserted point between ${lastIndex + 1} and 1.`);
    });
    insertMarker.addTo(edgeInsertLayer);
  }
}

function updateGeometryAndMetrics(withStatusTime = true) {
  lineLayer.setLatLngs(toLatLngArray());
  polygonLayer.setLatLngs(toLatLngArray());

  const metrics = computeMetrics(state.points);
  ui.areaOut.textContent = formatArea(metrics.areaM2, state.prefs.unitMode);
  ui.perimeterOut.textContent = formatDistance(metrics.perimeterM, state.prefs.unitMode);
  ui.pointsOut.textContent = String(state.points.length);
  if (withStatusTime) ui.updatedAtOut.textContent = nowDisplay();
}

function refreshShape(withStatusTime = true) {
  state.selectedIndexes = new Set(getSelectedIndexes());
  updateGeometryAndMetrics(withStatusTime);
  refreshVertexHandles();
}

function centerMapToPoints() {
  if (!state.points.length) return;
  map.fitBounds(L.latLngBounds(state.points.map((p) => [p.lat, p.lng])), { padding: [24, 24] });
}

function addPoint(lat, lng, source = "manual") {
  const incoming = { lat, lng };
  if (state.points.length) {
    const distance = pointDistance(state.points[state.points.length - 1], incoming);
    if (distance < state.prefs.minPointDistanceM) return false;
  }
  state.points.push(incoming);
  refreshShape();
  setStatus(`Point added via ${source}. Total points: ${state.points.length}`);
  return true;
}

function removeNearestPoint(latlng) {
  if (!state.points.length) return false;
  let bestIdx = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  const target = { lat: latlng.lat, lng: latlng.lng };

  state.points.forEach((point, idx) => {
    const d = pointDistance(point, target);
    if (d < bestDistance) {
      bestDistance = d;
      bestIdx = idx;
    }
  });

  if (bestIdx < 0 || bestDistance > 30) {
    setStatus("No nearby point to remove. Zoom in and try closer.");
    return false;
  }

  state.points.splice(bestIdx, 1);
  state.selectedIndexes = new Set(getSelectedIndexes());
  refreshShape();
  setStatus(`Removed nearest point (${bestDistance.toFixed(1)}m away).`);
  return true;
}

function clearAll() {
  state.points = [];
  state.selectedIndexes.clear();
  refreshShape();
  setStatus("Cleared boundary points.");
}

function closePolygon() {
  if (state.points.length < 3) {
    setStatus("Need at least 3 points to close polygon.");
    return;
  }
  refreshShape();
  centerMapToPoints();
  setStatus("Polygon closed.");
}

function stopGps() {
  if (state.watchId !== null) {
    navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
  }
  ui.startGpsBtn.disabled = false;
  ui.stopGpsBtn.disabled = true;
  setStatus("GPS tracking stopped.");
}

function resetGpsFilter() {
  state.gpsFilter = { smoothLat: null, smoothLng: null, lastTimestamp: null, lastAccepted: null };
}

function processGpsSample(position) {
  const { latitude, longitude, accuracy, speed } = position.coords;
  const nowTs = position.timestamp || Date.now();

  if (accuracy > state.prefs.maxAccuracyM) {
    setStatus(`Ignoring noisy sample (±${accuracy.toFixed(1)}m).`);
    return;
  }

  if (state.gpsFilter.smoothLat === null || state.gpsFilter.smoothLng === null) {
    state.gpsFilter.smoothLat = latitude;
    state.gpsFilter.smoothLng = longitude;
  } else {
    const a = state.prefs.smoothingAlpha;
    state.gpsFilter.smoothLat = a * latitude + (1 - a) * state.gpsFilter.smoothLat;
    state.gpsFilter.smoothLng = a * longitude + (1 - a) * state.gpsFilter.smoothLng;
  }

  const filtered = { lat: state.gpsFilter.smoothLat, lng: state.gpsFilter.smoothLng };
  if (state.gpsFilter.lastAccepted && state.gpsFilter.lastTimestamp) {
    const dt = Math.max((nowTs - state.gpsFilter.lastTimestamp) / 1000, 0.001);
    const inferred = speed && speed > 0 ? speed : pointDistance(state.gpsFilter.lastAccepted, filtered) / dt;
    if (inferred > state.prefs.maxSpeedMps) {
      setStatus(`Ignoring jumpy GPS point (~${inferred.toFixed(1)} m/s).`);
      return;
    }
  }

  const inserted = addPoint(filtered.lat, filtered.lng, "GPS");
  if (!inserted) setStatus(`GPS tracking... ±${accuracy.toFixed(1)}m (stationary)`);

  state.gpsFilter.lastAccepted = filtered;
  state.gpsFilter.lastTimestamp = nowTs;

  if (!state.userMarker) {
    state.userMarker = L.circleMarker([filtered.lat, filtered.lng], {
      radius: 7,
      color: "#0c9f5e",
      fillColor: "#0c9f5e",
      fillOpacity: 0.9
    }).addTo(map);
  } else {
    state.userMarker.setLatLng([filtered.lat, filtered.lng]);
  }
  showCurrentLocationMarker(filtered.lat, filtered.lng);

  map.setView([filtered.lat, filtered.lng], Math.max(18, map.getZoom()));
}

function destinationByMeters(start, bearing, distanceMeters) {
  const dest = turf.destination(turf.point([start.lng, start.lat]), distanceMeters / 1000, bearing, {
    units: "kilometers"
  });
  const [lng, lat] = dest.geometry.coordinates;
  return { lat, lng };
}

function buildCirclePath(center, radiusMeters, steps) {
  const path = [];
  for (let i = 0; i < steps; i += 1) {
    path.push(destinationByMeters(center, (360 / steps) * i, radiusMeters));
  }
  return path;
}

function buildRectanglePath(center, radiusMeters, steps) {
  const north = destinationByMeters(center, 0, radiusMeters);
  const south = destinationByMeters(center, 180, radiusMeters);
  const east = destinationByMeters(center, 90, radiusMeters * 1.45);
  const west = destinationByMeters(center, 270, radiusMeters * 1.45);

  const corners = [
    { lat: north.lat, lng: west.lng },
    { lat: north.lat, lng: east.lng },
    { lat: south.lat, lng: east.lng },
    { lat: south.lat, lng: west.lng }
  ];

  const stepsPerEdge = Math.max(1, Math.floor(steps / 4));
  const path = [];
  for (let i = 0; i < corners.length; i += 1) {
    const start = corners[i];
    const end = corners[(i + 1) % corners.length];
    for (let s = 0; s < stepsPerEdge; s += 1) {
      const t = s / stepsPerEdge;
      path.push({ lat: start.lat + (end.lat - start.lat) * t, lng: start.lng + (end.lng - start.lng) * t });
    }
  }
  return path;
}

function stopSimulation(withStatus = true) {
  if (state.simTimer) {
    clearInterval(state.simTimer);
    state.simTimer = null;
  }
  ui.stopSimulationBtn.disabled = true;
  ui.applyTemplateBtn.disabled = false;
  if (withStatus) setStatus("Simulation stopped.");
}

function runSimulation(path, label) {
  stopGps();
  stopSimulation(false);
  clearAll();

  let i = 0;
  state.simTimer = setInterval(() => {
    if (i >= path.length) {
      stopSimulation(false);
      closePolygon();
      setStatus(`${label} template applied.`);
      return;
    }
    const p = path[i];
    addPoint(p.lat, p.lng, "template");
    if (i === 0) map.setView([p.lat, p.lng], 18);
    i += 1;
  }, 180);

  ui.stopSimulationBtn.disabled = false;
  ui.applyTemplateBtn.disabled = true;
}

function parseGeoJson(text) {
  const geo = JSON.parse(text);
  let coords = [];

  if (geo.type === "FeatureCollection") {
    for (const feature of geo.features || []) {
      if (feature.geometry?.type === "Polygon") {
        coords = feature.geometry.coordinates[0];
        break;
      }
      if (feature.geometry?.type === "LineString") coords = feature.geometry.coordinates;
    }
  } else if (geo.type === "Feature") {
    if (geo.geometry?.type === "Polygon") coords = geo.geometry.coordinates[0];
    if (geo.geometry?.type === "LineString") coords = geo.geometry.coordinates;
  } else if (geo.type === "Polygon") {
    coords = geo.coordinates[0];
  } else if (geo.type === "LineString") {
    coords = geo.coordinates;
  }

  return coords
    .filter((c) => Array.isArray(c) && c.length >= 2)
    .map(([lng, lat]) => ({ lat, lng }));
}

function parseGpx(text) {
  const parser = new DOMParser();
  const gpxDoc = parser.parseFromString(text, "application/xml");
  const geo = toGeoJSON.gpx(gpxDoc);
  let coords = [];

  for (const f of geo.features || []) {
    if (f.geometry?.type === "LineString") {
      coords = f.geometry.coordinates;
      break;
    }
    if (f.geometry?.type === "MultiLineString" && f.geometry.coordinates[0]) {
      coords = f.geometry.coordinates[0];
      break;
    }
  }

  return coords.map(([lng, lat]) => ({ lat, lng }));
}

function loadSavedMeasurements() {
  const candidates = ["land-measure-saved-v3", "land-measure-saved-v2"];
  for (const key of candidates) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      return parsed
        .filter((m) => Array.isArray(m.points) && m.points.length >= 3)
        .map((m) => ({
          ...m,
          meta: {
            plotCode: normalizePlotCode(m.meta?.plotCode || m.plotCode || generatePlotCode()),
            plotName: m.meta?.plotName || m.name || "Untitled Plot",
            ownerName: m.meta?.ownerName || "",
            notes: m.meta?.notes || ""
          },
          updatedAt: m.updatedAt || m.createdAt || nowIso()
        }));
    } catch (_error) {
      continue;
    }
  }
  return [];
}

function persistSavedMeasurements() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.savedMeasurements));
}

function renderSavedList() {
  ui.savedList.innerHTML = "";
  if (!state.savedMeasurements.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No saved measurements";
    ui.savedList.appendChild(opt);
    ui.savedList.disabled = true;
    ui.loadSavedBtn.disabled = true;
    ui.deleteSavedBtn.disabled = true;
    return;
  }

  ui.savedList.disabled = false;
  ui.loadSavedBtn.disabled = false;
  ui.deleteSavedBtn.disabled = false;

  state.savedMeasurements.forEach((m) => {
    const opt = document.createElement("option");
    opt.value = m.id;
    opt.textContent = `${m.meta?.plotCode || "NO-CODE"} - ${m.name}`;
    ui.savedList.appendChild(opt);
  });
}

function saveCurrentMeasurement() {
  if (state.points.length < 3) {
    setStatus("Need at least 3 points before saving.");
    return;
  }

  const meta = getMeta();
  ui.plotCodeInput.value = meta.plotCode;

  const name = ui.saveNameInput.value.trim() || meta.plotName || `Measurement ${state.savedMeasurements.length + 1}`;
  const item = {
    id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    schemaVersion: SCHEMA_VERSION,
    deviceId: state.deviceId,
    name,
    meta,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    points: state.points.map((p) => ({ lat: p.lat, lng: p.lng })),
    metrics: computeMetrics(state.points),
    style: { ...state.style }
  };

  state.savedMeasurements.unshift(item);
  persistSavedMeasurements();
  renderSavedList();
  ui.savedList.value = item.id;
  ui.saveNameInput.value = "";
  setStatus(`Saved plot ${meta.plotCode}.`);
}

function loadMeasurement(item) {
  state.points = item.points.map((p) => ({ lat: p.lat, lng: p.lng }));
  ui.plotCodeInput.value = normalizePlotCode(item.meta?.plotCode || "");
  ui.plotNameInput.value = item.meta?.plotName || item.name || "";
  ui.ownerNameInput.value = item.meta?.ownerName || "";
  ui.notesInput.value = item.meta?.notes || "";

  if (item.style) {
    ui.strokeColorInput.value = item.style.stroke || ui.strokeColorInput.value;
    ui.fillColorInput.value = item.style.fill || ui.fillColorInput.value;
    ui.fillOpacityInput.value = String(clampNumber(item.style.fillOpacity, 0.05, 0.8, 0.18));
    applyPrefsToState();
    updatePolygonStyle();
  }

  refreshShape();
  centerMapToPoints();
  savePrefs();
}

function loadSelectedMeasurement() {
  const item = state.savedMeasurements.find((m) => m.id === ui.savedList.value);
  if (!item) {
    setStatus("Select a saved measurement first.");
    return;
  }
  loadMeasurement(item);
  setStatus(`Loaded plot ${item.meta?.plotCode || ""}.`);
}

function findByCode() {
  const code = normalizePlotCode(ui.plotCodeInput.value);
  if (!code) {
    setStatus("Enter a plot code first.");
    return;
  }

  const item = state.savedMeasurements.find((m) => normalizePlotCode(m.meta?.plotCode) === code);
  if (!item) {
    setStatus(`No saved plot found for code ${code}.`);
    return;
  }

  ui.savedList.value = item.id;
  loadMeasurement(item);
  setStatus(`Loaded plot by code: ${code}`);
}

function deleteSelectedMeasurement() {
  const idx = state.savedMeasurements.findIndex((m) => m.id === ui.savedList.value);
  if (idx < 0) {
    setStatus("Select a saved measurement first.");
    return;
  }

  const [removed] = state.savedMeasurements.splice(idx, 1);
  persistSavedMeasurements();
  renderSavedList();
  setStatus(`Deleted ${removed.meta?.plotCode || removed.name}.`);
}

function exportCurrentCsv() {
  if (!state.points.length) {
    setStatus("No boundary points to export.");
    return;
  }
  const csv = buildCsvFromPoints(state.points);
  const code = normalizePlotCode(ui.plotCodeInput.value) || "plot";
  downloadBlob(`${code}-boundary-${Date.now()}.csv`, new Blob([csv], { type: "text/csv;charset=utf-8" }));
  setStatus("CSV exported.");
}

function exportBackupJson() {
  downloadBlob(
    `land-measure-backup-${Date.now()}.json`,
    new Blob(
      [
        JSON.stringify(
          {
            schemaVersion: SCHEMA_VERSION,
            exportedAt: nowIso(),
            deviceId: state.deviceId,
            measurements: state.savedMeasurements
          },
          null,
          2
        )
      ],
      { type: "application/json" }
    )
  );
  setStatus("Backup exported.");
}

function mergeMeasurements(incoming) {
  const merged = new Map(state.savedMeasurements.map((item) => [item.id, item]));
  incoming.forEach((item) => {
    const prev = merged.get(item.id);
    if (!prev) {
      merged.set(item.id, item);
      return;
    }

    const prevTime = Date.parse(prev.updatedAt || prev.createdAt || 0);
    const itemTime = Date.parse(item.updatedAt || item.createdAt || 0);
    if (itemTime > prevTime) merged.set(item.id, item);
  });

  state.savedMeasurements = Array.from(merged.values()).sort(
    (a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0)
  );
  persistSavedMeasurements();
  renderSavedList();
}

async function importBackupFile(file) {
  setBusy(true, "Importing backup...");
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const measurements = Array.isArray(parsed) ? parsed : parsed.measurements;
    if (!Array.isArray(measurements)) throw new Error("Invalid backup format");

    const clean = measurements
      .filter((m) => Array.isArray(m.points) && m.points.length >= 3)
      .map((m) => ({
        ...m,
        meta: {
          plotCode: normalizePlotCode(m.meta?.plotCode || m.plotCode || generatePlotCode()),
          plotName: m.meta?.plotName || m.name || "Untitled Plot",
          ownerName: m.meta?.ownerName || "",
          notes: m.meta?.notes || ""
        },
        updatedAt: m.updatedAt || m.createdAt || nowIso(),
        schemaVersion: m.schemaVersion || SCHEMA_VERSION
      }));

    mergeMeasurements(clean);
    setStatus(`Imported ${clean.length} measurements.`);
  } catch (error) {
    setStatus(`Backup import failed: ${error.message}`);
  } finally {
    setBusy(false);
    ui.backupFile.value = "";
  }
}

async function captureMapDataUrl() {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const includeEditOverlays = state.prefs.includeEditOverlaysExport;
  const mapNode = document.getElementById("map");

  const temp = document.createElement("div");
  temp.style.position = "fixed";
  temp.style.left = "-10000px";
  temp.style.top = "0";
  temp.style.width = `${Math.max(800, mapNode.clientWidth)}px`;
  temp.style.height = `${Math.max(500, mapNode.clientHeight)}px`;
  temp.style.background = "#ffffff";
  document.body.appendChild(temp);

  let exportMap;
  try {
    exportMap = L.map(temp, {
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true
    });

    const activeBase = baseLayers[state.currentBaseLayer] || baseLayers.Road;
    const exportBase = L.tileLayer(activeBase._url, {
      ...activeBase.options,
      crossOrigin: true
    });
    exportBase.addTo(exportMap);

    const polygon = L.polygon(state.points.map((p) => [p.lat, p.lng]), {
      color: state.style.stroke,
      weight: 2,
      fillColor: state.style.fill,
      fillOpacity: state.style.fillOpacity
    }).addTo(exportMap);
    L.polyline(state.points.map((p) => [p.lat, p.lng]), { color: state.style.stroke, weight: 3 }).addTo(exportMap);

    if (includeEditOverlays) {
      state.points.forEach((p) => {
        L.circleMarker([p.lat, p.lng], {
          radius: 5,
          color: "#e67e00",
          fillColor: "#e67e00",
          fillOpacity: 1,
          weight: 2
        }).addTo(exportMap);
      });
    }

    if (state.points.length >= 2) {
      exportMap.fitBounds(polygon.getBounds().pad(0.25), { padding: [100, 100], maxZoom: 19, animate: false });
    } else if (state.points.length === 1) {
      exportMap.setView([state.points[0].lat, state.points[0].lng], 19, { animate: false });
    } else {
      exportMap.setView(map.getCenter(), map.getZoom(), { animate: false });
    }

    await Promise.race([
      new Promise((resolve) => exportBase.once("load", resolve)),
      sleep(1600)
    ]);
    await sleep(180);

    const canvas = await html2canvas(temp, {
      useCORS: true,
      backgroundColor: "#ffffff"
    });
    return canvas.toDataURL("image/png");
  } catch (_error) {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 600;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#f3f7fb";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#12202f";
    ctx.font = "20px Segoe UI";
    ctx.fillText("Map preview unavailable", 40, 60);
    return canvas.toDataURL("image/png");
  } finally {
    if (exportMap) exportMap.remove();
    temp.remove();
  }
}

function buildReportElement(mapImageUrl) {
  const report = document.createElement("div");
  const metrics = computeMetrics(state.points);
  const meta = getMeta();

  const rowLimit = Math.min(30, state.points.length);
  let rows = "";
  for (let i = 0; i < rowLimit; i += 1) {
    rows += `<tr><td>${i + 1}</td><td>${state.points[i].lat.toFixed(7)}</td><td>${state.points[i].lng.toFixed(7)}</td></tr>`;
  }

  report.style.width = "1100px";
  report.style.background = "#ffffff";
  report.style.color = "#12202f";
  report.style.padding = "16px";
  report.innerHTML = `
    <h1 style="margin:0 0 8px;font-size:27px">Land Measurement Report</h1>
    <p style="margin:0 0 10px;color:#4a5b6d">Generated: ${nowDisplay()}</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px">
      <div style="border:1px solid #d8e0e8;border-radius:8px;padding:8px"><strong>Plot Code</strong><br/>${meta.plotCode}</div>
      <div style="border:1px solid #d8e0e8;border-radius:8px;padding:8px"><strong>Plot Name</strong><br/>${meta.plotName}</div>
      <div style="border:1px solid #d8e0e8;border-radius:8px;padding:8px"><strong>Owner</strong><br/>${meta.ownerName || "-"}</div>
      <div style="border:1px solid #d8e0e8;border-radius:8px;padding:8px"><strong>Points</strong><br/>${state.points.length}</div>
      <div style="border:1px solid #d8e0e8;border-radius:8px;padding:8px"><strong>Area</strong><br/>${formatArea(metrics.areaM2, state.prefs.unitMode)}</div>
      <div style="border:1px solid #d8e0e8;border-radius:8px;padding:8px"><strong>Perimeter</strong><br/>${formatDistance(metrics.perimeterM, state.prefs.unitMode)}</div>
    </div>
    <div style="margin-bottom:12px;border:1px solid #d8e0e8;border-radius:8px;padding:8px"><strong>Notes:</strong> ${meta.notes || "-"}</div>
    <img src="${mapImageUrl}" style="width:100%;border:1px solid #d8e0e8;border-radius:8px;margin-bottom:12px" />
    <h2 style="font-size:18px;margin:0 0 8px">Coordinates (${rowLimit}/${state.points.length})</h2>
    <table style="width:100%;border-collapse:collapse;font-size:12px">
      <thead><tr><th style="text-align:left;border-bottom:1px solid #d8e0e8">#</th><th style="text-align:left;border-bottom:1px solid #d8e0e8">Latitude</th><th style="text-align:left;border-bottom:1px solid #d8e0e8">Longitude</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  return report;
}

async function exportReportImage() {
  if (state.points.length < 3) {
    setStatus("Need at least 3 points before export.");
    return;
  }
  setBusy(true, "Rendering report image...");
  try {
    const mapImage = await captureMapDataUrl();
    const report = buildReportElement(mapImage);
    document.body.appendChild(report);
    report.style.position = "fixed";
    report.style.left = "-10000px";

    const canvas = await html2canvas(report, { useCORS: true, backgroundColor: "#ffffff" });
    document.body.removeChild(report);

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${normalizePlotCode(ui.plotCodeInput.value) || "plot"}-report-${Date.now()}.png`;
    link.click();
    setStatus("Report image exported.");
  } catch (error) {
    setStatus(`Image export failed: ${error.message}`);
  } finally {
    setBusy(false);
  }
}

async function exportReportPdf() {
  if (state.points.length < 3) {
    setStatus("Need at least 3 points before export.");
    return;
  }
  setBusy(true, "Rendering PDF...");
  try {
    const mapImage = await captureMapDataUrl();
    const report = buildReportElement(mapImage);
    document.body.appendChild(report);
    report.style.position = "fixed";
    report.style.left = "-10000px";

    const canvas = await html2canvas(report, { useCORS: true, backgroundColor: "#ffffff" });
    document.body.removeChild(report);

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const ratio = Math.min((pageW - margin * 2) / canvas.width, (pageH - margin * 2) / canvas.height);

    pdf.addImage(canvas.toDataURL("image/jpeg", 0.93), "JPEG", margin, margin, canvas.width * ratio, canvas.height * ratio);
    pdf.save(`${normalizePlotCode(ui.plotCodeInput.value) || "plot"}-report-${Date.now()}.pdf`);
    setStatus("Report PDF exported.");
  } catch (error) {
    setStatus(`PDF export failed: ${error.message}`);
  } finally {
    setBusy(false);
  }
}

async function pushSync() {
  const endpoint = ui.syncEndpointInput.value.trim();
  if (!endpoint) {
    setStatus("Set sync endpoint first.");
    return;
  }

  saveSyncConfig();
  setBusy(true, "Pushing measurements...");
  try {
    const headers = { "Content-Type": "application/json" };
    if (ui.syncTokenInput.value.trim()) headers.Authorization = `Bearer ${ui.syncTokenInput.value.trim()}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        deviceId: state.deviceId,
        sentAt: nowIso(),
        measurements: state.savedMeasurements
      })
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    setStatus(`Push complete (${state.savedMeasurements.length} plots).`);
  } catch (error) {
    setStatus(`Push failed: ${error.message}`);
  } finally {
    setBusy(false);
  }
}

async function pullSync() {
  const endpoint = ui.syncEndpointInput.value.trim();
  if (!endpoint) {
    setStatus("Set sync endpoint first.");
    return;
  }

  saveSyncConfig();
  setBusy(true, "Pulling measurements...");
  try {
    const headers = {};
    if (ui.syncTokenInput.value.trim()) headers.Authorization = `Bearer ${ui.syncTokenInput.value.trim()}`;

    const response = await fetch(endpoint, { method: "GET", headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    const incoming = Array.isArray(data) ? data : data.measurements;
    if (!Array.isArray(incoming)) throw new Error("Invalid sync payload");

    const clean = incoming.filter((m) => Array.isArray(m.points) && m.points.length >= 3);
    mergeMeasurements(clean);
    setStatus(`Pull complete (${clean.length} merged).`);
  } catch (error) {
    setStatus(`Pull failed: ${error.message}`);
  } finally {
    setBusy(false);
  }
}

function updateLegend() {
  if (!state.legendControl || !state.legendControl._container) return;
  state.legendControl._container.innerHTML = `
    <strong>Map Legend</strong>
    <div><span class="dot" style="background:${state.style.stroke}"></span>Boundary</div>
    <div><span class="dot" style="background:${state.style.fill};opacity:${state.style.fillOpacity}"></span>Plot fill</div>
    <div><span class="dot" style="background:#fff;border:1px solid ${state.style.stroke}"></span>Diamond handle = insert point</div>
    <div><span class="dot" style="background:#e67e00"></span>Selected point</div>
    <div><span class="dot" style="background:#ff7a00"></span>Current location</div>
    <div>Draw Mode: ${state.manualMode ? state.drawMode.toUpperCase() : "OFF"}</div>
    <div>Selected: ${getSelectedIndexes().length}</div>
    <div>Basemap: ${state.currentBaseLayer}</div>
  `;
}

function mountLegend() {
  state.legendControl = L.control({ position: "bottomright" });
  state.legendControl.onAdd = () => {
    const div = L.DomUtil.create("div", "map-legend");
    div.innerHTML = "Loading legend...";
    return div;
  };
  state.legendControl.addTo(map);
  updateLegend();
}

function showCurrentLocationMarker(lat, lng) {
  if (!state.currentLocationMarker) {
    state.currentLocationMarker = L.circleMarker([lat, lng], {
      radius: 6,
      color: "#ff7a00",
      fillColor: "#ff7a00",
      fillOpacity: 0.95,
      weight: 2
    })
      .bindTooltip("Current location", { direction: "top", offset: [0, -8] })
      .addTo(map);
  } else {
    state.currentLocationMarker.setLatLng([lat, lng]);
  }
}

function centerToCurrentLocation() {
  if (!navigator.geolocation) {
    setStatus("Geolocation not supported.");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      showCurrentLocationMarker(latitude, longitude);
      map.setView([latitude, longitude], 18);
      setStatus("Centered on your location.");
    },
    () => {
      setStatus("Could not get your location.");
    },
    { enableHighAccuracy: true, timeout: 6000 }
  );
}

function openStreetViewAtCenter() {
  const c = map.getCenter();
  const url = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${c.lat},${c.lng}`;
  const popup = window.open(url, "_blank", "noopener,noreferrer");
  if (!popup) {
    window.location.href = url;
  }
  setStatus("Opened Street View at map center. Polygon remains on this tab.");
}

function nudgeStepMeters() {
  return clampNumber(ui.nudgeStepInput.value, 0.2, 100, 1.5);
}

function rotateStepDegrees() {
  return clampNumber(ui.rotateDegInput.value, -180, 180, 10);
}

function scaleFactorValue() {
  return clampNumber(ui.scaleFactorInput.value, 0.5, 2.5, 1.05);
}

async function searchAndMoveMap() {
  const query = ui.mapSearchInput.value.trim();
  if (!query) {
    setStatus("Enter a location to search.");
    return;
  }

  setBusy(true, "Searching location...");
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", query);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "1");

    const response = await fetch(url.toString(), {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const rows = await response.json();
    if (!Array.isArray(rows) || !rows.length) {
      setStatus(`No location found for "${query}".`);
      return;
    }

    const hit = rows[0];
    const lat = Number(hit.lat);
    const lon = Number(hit.lon);
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      throw new Error("Invalid coordinates from search");
    }

    map.setView([lat, lon], 17);
    setStatus(`Moved map to ${hit.display_name}.`);
  } catch (error) {
    setStatus(`Search failed: ${error.message}`);
  } finally {
    setBusy(false);
  }
}

function enablePwaInstall() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.deferredInstallPrompt = event;
    ui.installBtn.hidden = false;
  });

  ui.installBtn.addEventListener("click", async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    ui.installBtn.hidden = true;
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {
      setStatus("Service worker registration failed.");
    });
  }
}

function hideOnboardingIfDismissed() {
  if (localStorage.getItem(ONBOARDING_KEY) === "1") ui.onboarding.hidden = true;
}

function setPane(name) {
  ui.paneButtons.forEach((btn) => btn.classList.toggle("active", btn.dataset.pane === name));
  ui.panes.forEach((pane) => pane.classList.toggle("active", pane.id === name));
}

function populateBasemapOptions() {
  ui.mapLayerSelect.innerHTML = "";
  Object.keys(baseLayers).forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    ui.mapLayerSelect.appendChild(option);
  });
}

function wireEvents() {
  ui.menuToggleBtn.addEventListener("click", () => {
    ui.sidePanel.classList.toggle("open");
  });

  ui.paneButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setPane(btn.dataset.pane);
    });
  });

  ui.dismissOnboardingBtn.addEventListener("click", () => {
    ui.onboarding.hidden = true;
    localStorage.setItem(ONBOARDING_KEY, "1");
  });

  ui.manualModeBtn.addEventListener("click", () => {
    state.manualMode = !state.manualMode;
    if (!state.manualMode) {
      state.selectedIndexes.clear();
      state.drawMode = "add";
      ui.drawModeBtn.textContent = "Mode: Add";
    }
    ui.manualModeBtn.textContent = `Manual: ${state.manualMode ? "On" : "Off"}`;
    refreshVertexHandles();
    updateLegend();
    setStatus(state.manualMode ? "Manual edit enabled." : "Manual edit disabled.");
  });

  ui.drawModeBtn.addEventListener("click", () => {
    const order = ["add", "erase", "select"];
    const next = order[(order.indexOf(state.drawMode) + 1) % order.length];
    state.drawMode = next;
    ui.drawModeBtn.textContent = `Mode: ${next.charAt(0).toUpperCase()}${next.slice(1)}`;
    if (next !== "select") {
      state.selectedIndexes.clear();
    }
    refreshVertexHandles();
    updateLegend();
    setStatus(`Draw mode set to ${state.drawMode}.`);
  });

  map.on("click", (event) => {
    if (!state.manualMode) return;
    if (state.drawMode === "add") {
      addPoint(event.latlng.lat, event.latlng.lng, "manual");
    } else if (state.drawMode === "erase") {
      removeNearestPoint(event.latlng);
    } else {
      state.selectedIndexes.clear();
      refreshVertexHandles();
      updateLegend();
      setStatus("Selection cleared.");
    }
  });

  ui.undoBtn.addEventListener("click", () => {
    if (!state.points.length) return;
    state.points.pop();
    refreshShape();
    setStatus("Removed last point.");
  });

  ui.selectAllBtn.addEventListener("click", () => {
    state.selectedIndexes = new Set(state.points.map((_, idx) => idx));
    refreshVertexHandles();
    updateLegend();
    setStatus(`Selected all ${state.points.length} points.`);
  });

  ui.clearSelectionBtn.addEventListener("click", () => {
    state.selectedIndexes.clear();
    refreshVertexHandles();
    updateLegend();
    setStatus("Selection cleared.");
  });

  ui.nudgeNorthBtn.addEventListener("click", () => moveSelectedByMeters(0, nudgeStepMeters()));
  ui.nudgeSouthBtn.addEventListener("click", () => moveSelectedByMeters(180, nudgeStepMeters()));
  ui.nudgeWestBtn.addEventListener("click", () => moveSelectedByMeters(270, nudgeStepMeters()));
  ui.nudgeEastBtn.addEventListener("click", () => moveSelectedByMeters(90, nudgeStepMeters()));
  ui.rotateLeftBtn.addEventListener("click", () => rotateSelectedByDegrees(-Math.abs(rotateStepDegrees())));
  ui.rotateRightBtn.addEventListener("click", () => rotateSelectedByDegrees(Math.abs(rotateStepDegrees())));
  ui.scaleUpBtn.addEventListener("click", () => scaleSelected(Math.abs(scaleFactorValue())));
  ui.scaleDownBtn.addEventListener("click", () => scaleSelected(1 / Math.abs(scaleFactorValue())));

  ui.clearBtn.addEventListener("click", () => {
    stopGps();
    stopSimulation(false);
    clearAll();
  });

  ui.closePolygonBtn.addEventListener("click", closePolygon);

  ui.applyTemplateBtn.addEventListener("click", () => {
    const kind = ui.polygonTypeSelect.value;
    if (kind === "free") {
      setStatus("Free draw selected. Use Manual mode to place points.");
      return;
    }
    const radius = clampNumber(ui.simRadiusInput.value, 5, 1000, 25);
    const steps = clampNumber(ui.simStepsInput.value, 6, 200, 24);
    const center = map.getCenter();

    if (kind === "rectangle") {
      runSimulation(buildRectanglePath(center, radius, Math.max(8, steps)), "Rectangle");
      return;
    }
    runSimulation(buildCirclePath(center, radius, steps), "Circle");
  });

  ui.stopSimulationBtn.addEventListener("click", () => stopSimulation(true));

  ui.startGpsBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      setStatus("Geolocation not supported.");
      return;
    }
    if (state.watchId !== null) return;

    savePrefs();
    resetGpsFilter();
    stopSimulation(false);

    state.watchId = navigator.geolocation.watchPosition(
      (pos) => processGpsSample(pos),
      (err) => {
        setStatus(`GPS error: ${err.message}`);
        stopGps();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 }
    );

    ui.startGpsBtn.disabled = true;
    ui.stopGpsBtn.disabled = false;
    setStatus("Recording started. Walk the boundary, then tap Stop GPS and Close Polygon.");
  });

  ui.stopGpsBtn.addEventListener("click", stopGps);

  ui.routeFile.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true, "Importing route...");
    try {
      const text = await file.text();
      let imported = file.name.toLowerCase().endsWith(".gpx") ? parseGpx(text) : parseGeoJson(text);
      if (imported.length > 1 && pointDistance(imported[0], imported[imported.length - 1]) < 5) {
        imported = imported.slice(0, imported.length - 1);
      }
      if (!imported.length) throw new Error("No valid coordinates in file");
      state.points = imported;
      refreshShape();
      centerMapToPoints();
      setStatus(`Imported ${imported.length} points from ${file.name}.`);
    } catch (error) {
      setStatus(`Import failed: ${error.message}`);
    } finally {
      ui.routeFile.value = "";
      setBusy(false);
    }
  });

  ui.generatePlotCodeBtn.addEventListener("click", () => {
    ui.plotCodeInput.value = generatePlotCode();
    savePrefs();
    setStatus(`Plot code generated: ${ui.plotCodeInput.value}`);
  });

  ui.findByCodeBtn.addEventListener("click", findByCode);

  [ui.plotCodeInput, ui.plotNameInput, ui.ownerNameInput, ui.notesInput].forEach((el) => {
    el.addEventListener("change", () => {
      if (el === ui.plotCodeInput) ui.plotCodeInput.value = normalizePlotCode(ui.plotCodeInput.value);
      savePrefs();
    });
  });

  ui.saveMeasurementBtn.addEventListener("click", saveCurrentMeasurement);
  ui.loadSavedBtn.addEventListener("click", loadSelectedMeasurement);
  ui.deleteSavedBtn.addEventListener("click", deleteSelectedMeasurement);

  ui.exportPdfBtn.addEventListener("click", exportReportPdf);
  ui.exportImageBtn.addEventListener("click", exportReportImage);
  ui.exportCsvBtn.addEventListener("click", exportCurrentCsv);
  ui.exportBackupJsonBtn.addEventListener("click", exportBackupJson);
  ui.includeEditOverlaysExport.addEventListener("change", savePrefs);

  ui.backupFile.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) importBackupFile(file);
  });

  ui.pushSyncBtn.addEventListener("click", pushSync);
  ui.pullSyncBtn.addEventListener("click", pullSync);
  [ui.syncEndpointInput, ui.syncTokenInput].forEach((el) => el.addEventListener("change", saveSyncConfig));

  ui.openStreetViewBtn.addEventListener("click", openStreetViewAtCenter);
  ui.centerToUserBtn.addEventListener("click", centerToCurrentLocation);
  ui.searchMapBtn.addEventListener("click", searchAndMoveMap);
  ui.mapSearchInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      searchAndMoveMap();
    }
  });

  ui.mapLayerSelect.addEventListener("change", () => {
    setBaseLayer(ui.mapLayerSelect.value);
    savePrefs();
    setStatus(`Basemap switched to ${ui.mapLayerSelect.value}.`);
  });

  ui.applyStyleBtn.addEventListener("click", () => {
    savePrefs();
    updatePolygonStyle();
    setStatus("Polygon style updated.");
  });

  ui.saveCalibrationBtn.addEventListener("click", () => {
    savePrefs();
    refreshShape();
    setStatus("Calibration and units saved.");
  });

  ui.unitMode.addEventListener("change", () => {
    savePrefs();
    refreshShape();
  });
}

function initLocation() {
  if (!navigator.geolocation) {
    map.setView([40.7128, -74.006], 13);
    setStatus("Using default center.");
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      showCurrentLocationMarker(pos.coords.latitude, pos.coords.longitude);
      map.setView([pos.coords.latitude, pos.coords.longitude], 18);
      setStatus("Centered near your location.");
    },
    () => {
      map.setView([40.7128, -74.006], 13);
      setStatus("Using default center. Use My Location anytime.");
    },
    { enableHighAccuracy: true, timeout: 5000 }
  );
}

function init() {
  populateBasemapOptions();
  hideOnboardingIfDismissed();
  loadSyncConfig();
  loadPrefs();

  if (!ui.plotCodeInput.value) ui.plotCodeInput.value = generatePlotCode();

  state.savedMeasurements = loadSavedMeasurements();
  renderSavedList();

  updatePolygonStyle();
  setBaseLayer(state.currentBaseLayer);
  refreshShape();
  mountLegend();

  wireEvents();
  initLocation();
  enablePwaInstall();
}

init();
