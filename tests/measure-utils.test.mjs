import test from "node:test";
import assert from "node:assert/strict";
import { clampNumber, formatArea, formatDistance } from "../measure-utils.mjs";

test("formatDistance metric", () => {
  assert.equal(formatDistance(12.345, "metric"), "12.35 m");
  assert.equal(formatDistance(1520, "metric"), "1.520 km");
});

test("formatDistance imperial", () => {
  assert.equal(formatDistance(10, "imperial"), "32.81 ft");
  assert.equal(formatDistance(1800, "imperial"), "1.118 mi");
});

test("formatArea modes", () => {
  assert.equal(formatArea(100, "metric"), "100.00 m²");
  assert.match(formatArea(100, "acres"), /acres/);
  assert.match(formatArea(100, "imperial"), /ft²/);
});

test("clampNumber honors bounds", () => {
  assert.equal(clampNumber(5, 1, 10, 2), 5);
  assert.equal(clampNumber(99, 1, 10, 2), 10);
  assert.equal(clampNumber(-2, 1, 10, 2), 1);
  assert.equal(clampNumber("x", 1, 10, 2), 2);
});
