export const SCHEMA_VERSION = 2;

export function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (Number.isNaN(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function formatDistance(meters, mode = "metric") {
  if (mode === "imperial") {
    const feet = meters * 3.28084;
    if (feet >= 5280) return `${(feet / 5280).toFixed(3)} mi`;
    return `${feet.toFixed(2)} ft`;
  }

  if (meters >= 1000) return `${(meters / 1000).toFixed(3)} km`;
  return `${meters.toFixed(2)} m`;
}

export function formatArea(squareMeters, mode = "metric") {
  const squareFeet = squareMeters * 10.7639;
  const acres = squareMeters / 4046.8564224;

  if (mode === "acres") {
    return `${acres.toFixed(4)} acres (${squareFeet.toFixed(2)} ft²)`;
  }

  if (mode === "imperial") {
    return `${squareFeet.toFixed(2)} ft² (${acres.toFixed(4)} acres)`;
  }

  if (squareMeters >= 10000) {
    const hectares = squareMeters / 10000;
    return `${squareMeters.toFixed(2)} m² (${hectares.toFixed(4)} ha)`;
  }

  return `${squareMeters.toFixed(2)} m²`;
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildCsvFromPoints(points) {
  const lines = ["index,latitude,longitude"];
  points.forEach((p, idx) => {
    lines.push(`${idx + 1},${p.lat},${p.lng}`);
  });
  return lines.join("\n");
}

export function nowIso() {
  return new Date().toISOString();
}

export function nowDisplay() {
  return new Date().toLocaleString();
}
