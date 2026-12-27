import { EndType, JoinType, inflatePathsD, isPositiveD, type PathD } from "clipper2-ts";

export const beaconTones = ["attention", "accent", "info", "warn", "danger", "muted"] as const;
export type BeaconTone = (typeof beaconTones)[number];
export const beaconMotions = ["sweep", "pulse", "draw", "still"] as const;
export type BeaconMotion = (typeof beaconMotions)[number];
export const beaconDefaults = { gap: 4, width: 3, glow: 4, intensity: 0.5, radius: 5 };
export const beaconIntents = {
  highlight: { tone: "attention", motion: "sweep", duration: 1800 },
  focus: { tone: "info", motion: "sweep", duration: 1550 },
  action: { tone: "attention", motion: "sweep", duration: 1350 },
  warning: { tone: "danger", motion: "sweep", duration: 1400 },
  ping: { tone: "accent", motion: "pulse", duration: 900 },
} as const;
export type BeaconIntent = keyof typeof beaconIntents;
/** How a highlight looks. Whatever it leaves out comes from its intent and `beaconDefaults`. */
export type BeaconTreatment = {
  intent?: BeaconIntent;
  /** `bar` is a track along the lower edge with a light that runs to and fro. */
  shape?: "bar";
  tone?: BeaconTone;
  /** Any CSS colour, in place of the tone. */
  color?: string;
  /** Colours the lower half of the outline. */
  secondary?: string;
  /** Colour of the light that sweeps along the outline. */
  glint?: string;
  dashed?: boolean;
  motion?: BeaconMotion;
  speed?: number;
  /** 0 to 1. At 0.5 the stroke, glow and speed apply unchanged. */
  intensity?: number;
  /** Pixels between the element and the outline. */
  gap?: number;
  width?: number;
  glow?: number;
  /** Corner radius of a box. */
  radius?: number;
};

/** What every tabletop game marks. A game adds its own situations as a record of `BeaconTreatment`. */
export const beaconPresets = {
  selected: { intent: "highlight", tone: "accent", intensity: 0.65 },
  rehearsal: { intent: "focus", tone: "attention", intensity: 0.35 },
  nextAction: { intent: "action" },
  availableAction: { intent: "action", tone: "accent" },
  urgentAction: { intent: "action", tone: "danger", intensity: 0.85 },
  activePlayer: { intent: "highlight", shape: "bar", width: 5 },
  tablePing: { intent: "ping" },
  interfacePing: { intent: "ping" },
} as const satisfies Record<string, BeaconTreatment>;
export type BeaconPreset = keyof typeof beaconPresets;

export type BeaconPath = { d: string; viewBox: string };
export type BeaconShape = "circle" | "ellipse" | "box" | BeaconPath;
export type BeaconTarget = Element | { element: Element; shape: BeaconShape };

/** A closed SVG path as an outline. It is stretched over the element. */
export function beaconPath(d: string, viewBox = "0 0 100 100"): BeaconPath {
  const box = viewBox.trim().split(/[ ,]+/).map(Number);
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2]! <= 0 || box[3]! <= 0 || !/^\s*m.*z\s*$/is.test(d)) {
    throw new Error("A beacon needs a closed SVG path and a positive viewBox");
  }
  if (typeof CSS !== "undefined" && !CSS.supports("clip-path", "path(" + JSON.stringify(d.replace(/\s+/g, " ")) + ")")) {
    throw new Error("Invalid SVG path");
  }
  return { d, viewBox: box.join(" ") };
}

export function beaconPolygon(points: readonly (readonly [number, number])[], viewBox?: string) {
  if (points.length < 3 || !points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) {
    throw new Error("A beacon polygon needs at least three finite points");
  }
  return beaconPath("M" + points.map(([x, y]) => x + " " + y).join("L") + "Z", viewBox);
}

export function beaconOutline(shape: BeaconShape, w: number, h: number, radius: number): BeaconPath {
  if (typeof shape === "object") return shape;
  const viewBox = `0 0 ${w} ${h}`;
  const r = Math.min(w / 2, h / 2);
  if (shape !== "box") {
    const x = shape === "circle" ? r : w / 2;
    const y = shape === "circle" ? r : h / 2;
    return { viewBox, d: `M${w/2-x} ${h/2}a${x} ${y} 0 1 1 ${2*x} 0a${x} ${y} 0 1 1 ${-2*x} 0Z` };
  }
  const c = Math.min(radius, r);
  return { viewBox, d: `M${c} 0H${w-c}Q${w} 0 ${w} ${c}V${h-c}Q${w} ${h} ${w-c} ${h}H${c}Q0 ${h} 0 ${h-c}V${c}Q0 0 ${c} 0Z` };
}

export function targetElement(target: BeaconTarget) {
  return "element" in target ? target.element : target;
}

function footprint(target: BeaconTarget, origin: DOMRect): PathD {
  const element = targetElement(target);
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height) return [];
  if (target instanceof SVGGeometryElement) {
    const matrix = target.getScreenCTM();
    if (!matrix) return [];
    return sample(target, p => {
      const screen = p.matrixTransform(matrix);
      return { x: screen.x - origin.left, y: screen.y - origin.top };
    });
  }
  const radius = getComputedStyle(element).borderTopLeftRadius;
  const corner = radius.endsWith("%") ? parseFloat(radius) / 100 * Math.min(rect.width, rect.height) : parseFloat(radius);
  const shape = beaconOutline("element" in target ? target.shape : "box", rect.width, rect.height, corner || 0);
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", shape.d);
  const [left, top, width, height] = shape.viewBox.split(/[ ,]+/).map(Number) as [
    number,
    number,
    number,
    number,
  ];
  return sample(path, p => ({
    x: rect.left - origin.left + (p.x - left) * rect.width / width,
    y: rect.top - origin.top + (p.y - top) * rect.height / height,
  }));
}

function sample(path: SVGGeometryElement, map: (point: DOMPoint) => PathD[number]): PathD {
  const length = path.getTotalLength();
  const count = Math.max(48, Math.min(256, Math.ceil(length / 2)));
  const points = Array.from({ length: count }, (_, i) => map(path.getPointAtLength(length * i / count)));
  return isPositiveD(points) ? points : points.reverse();
}

// A taut outline around the group avoids inner seams and narrow bridges between distant targets.
function hull(points: PathD) {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  function half(ordered: PathD) {
    const chain: PathD = [];
    for (const point of ordered) {
      while (chain.length >= 2) {
        const a = chain.at(-2)!;
        const b = chain.at(-1)!;
        if ((b.x - a.x) * (point.y - a.y) > (b.y - a.y) * (point.x - a.x)) break;
        chain.pop();
      }
      chain.push(point);
    }
    chain.pop();
    return chain;
  }
  return [...half(points), ...half(points.reverse())];
}

/** One padded outline around everything. */
export function beaconPerimeter(paths: PathD[], gap: number) {
  if (!paths.length) return "";
  const outline = paths.length === 1 ? paths[0]! : hull(paths.flat());
  const outer = inflatePathsD([outline], gap, JoinType.Round, EndType.Polygon).find(isPositiveD);
  return outer ? "M" + outer.map(p => p.x + " " + p.y).join("L") + "Z" : "";
}

export function traceElements(targets: readonly BeaconTarget[], origin: DOMRect, gap: number) {
  const paths = targets.map(target => footprint(target, origin)).filter(path => path.length);
  return beaconPerimeter(paths, gap);
}
