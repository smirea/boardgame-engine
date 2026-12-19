import { expect, test } from "bun:test";
import { fitBoard, screenOf } from "./fit.ts";

test("the kept region stays centred between the two HUD edges as the hand grows", () => {
  const sheet = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
  const cities = { ...sheet, minZ: -28, maxZ: 35 };
  const aspect = 951 / 585;
  for (const bottom of [0.14, 0.15, 0.28]) {
    const top = 0.15;
    const view = fitBoard(sheet, aspect, 45, 0.3, {
      bounds: cities, left: 0.02, right: 0.02, top, bottom,
    });
    const project = screenOf(view, aspect, 45);
    const north = project({ x: 0, z: cities.minZ }).y;
    const south = project({ x: 0, z: cities.maxZ }).y;
    expect(north).toBeGreaterThanOrEqual(top);
    expect(south).toBeLessThanOrEqual(1 - bottom);
    expect(north - top).toBeCloseTo(1 - bottom - south, 5);
    expect(project({ x: 0, z: sheet.minZ }).y).toBeGreaterThanOrEqual(0);
    expect(project({ x: 0, z: sheet.maxZ }).y).toBeLessThanOrEqual(1);
  }
});
