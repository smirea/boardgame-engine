export type Point2D = { x: number; y: number };

export type Box2D = {
  x: number;
  y: number;
  width: number;
  height: number;
};

function cross(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function samePoint(a: Point2D, b: Point2D): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < 1e-6;
}

export function distanceToSegment(point: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lenSq));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

// Proper segment intersection: segments that only touch at a shared endpoint do not cross.
export function segmentsCross(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export function segmentIntersection(
  a: Point2D,
  b: Point2D,
  c: Point2D,
  d: Point2D,
): Point2D | null {
  if (!segmentsCross(a, b, c, d)) return null;
  const denom = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
  if (Math.abs(denom) < 1e-12) return null;
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / denom;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function perturbedSide(a: Point2D, b: Point2D, p: Point2D, shift: 1 | -1): number {
  const area = cross(a, b, p);
  if (area !== 0) return area > 0 ? 1 : -1;
  if (a.y !== b.y) return (a.y - b.y) * shift > 0 ? 1 : -1;
  return (b.x - a.x) * shift > 0 ? 1 : -1;
}

// Simulation-of-Simplicity crossing test so a segment passing through an interior polyline vertex counts once.
export function crossesLineSegment(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  if (perturbedSide(a, b, c, 1) === perturbedSide(a, b, d, 1)) return false;
  return perturbedSide(c, d, a, -1) !== perturbedSide(c, d, b, -1);
}

function polylineLegs(course: readonly Point2D[]): [Point2D, Point2D][] {
  const legs: [Point2D, Point2D][] = [];
  for (let i = 1; i < course.length; i++) {
    legs.push([course[i - 1]!, course[i]!]);
  }
  return legs;
}

export function polylinesCross(
  one: readonly Point2D[],
  other: readonly Point2D[],
  options?: { sharedEndClearance?: number },
): boolean {
  if (one.length < 2 || other.length < 2) return false;
  const clearance = options?.sharedEndClearance ?? 3.2;
  const shared = [one[0]!, one[one.length - 1]!].filter(
    (end) => samePoint(end, other[0]!) || samePoint(end, other[other.length - 1]!),
  );
  const legsA = polylineLegs(one);
  const legsB = polylineLegs(other);
  return legsA.some(([a, b]) =>
    legsB.some(([c, d]) => {
      const hit = segmentIntersection(a, b, c, d);
      return (
        hit !== null &&
        shared.every((end) => Math.hypot(hit.x - end.x, hit.y - end.y) >= clearance)
      );
    }),
  );
}

export function polylinesRunAlongside(
  one: readonly Point2D[],
  other: readonly Point2D[],
  options?: {
    alongsideDistance?: number;
    endClearance?: number;
    maxSharedLength?: number;
    sampleStep?: number;
  },
): boolean {
  if (one.length < 2 || other.length < 2) return false;
  const alongside = options?.alongsideDistance ?? 1.2;
  const endClearance = options?.endClearance ?? 3.2;
  const maxShared = options?.maxSharedLength ?? 6;
  const step = options?.sampleStep ?? 0.3;
  const ends = [one[0]!, one[one.length - 1]!, other[0]!, other[other.length - 1]!];
  const otherLegs = polylineLegs(other);
  let together = 0;

  for (const [a, b] of polylineLegs(one)) {
    const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k < count; k++) {
      const point = {
        x: a.x + ((b.x - a.x) * k) / count,
        y: a.y + ((b.y - a.y) * k) / count,
      };
      if (ends.some((end) => Math.hypot(point.x - end.x, point.y - end.y) < endClearance)) continue;
      if (otherLegs.some(([c, d]) => distanceToSegment(point, c, d) < alongside)) {
        together += step;
      }
    }
  }
  return together > maxShared;
}

export function polylineRunsOver(
  course: readonly Point2D[],
  node: Point2D,
  clearance = 2.5,
): boolean {
  if (course.length < 2) return false;
  if (samePoint(node, course[0]!) || samePoint(node, course[course.length - 1]!)) return false;
  return polylineLegs(course).some(([a, b]) => distanceToSegment(node, a, b) < clearance);
}

export function polylineCrossingsCount(
  course: readonly Point2D[],
  boundaries: readonly (readonly Point2D[])[],
): number {
  const courseLegs = polylineLegs(course);
  let count = 0;
  for (const boundary of boundaries) {
    const boundaryLegs = polylineLegs(boundary);
    for (const [a, b] of courseLegs) {
      for (const [c, d] of boundaryLegs) {
        if (crossesLineSegment(a, b, c, d)) count++;
      }
    }
  }
  return count;
}

export type SampledPolyline = {
  readonly total: number;
  at: (fraction: number) => Point2D & { heading: number };
};

// Arc-length parameterized polyline sampler for smooth token travel along curved routes.
export function samplePolyline(course: readonly Point2D[]): SampledPolyline {
  if (course.length === 0) {
    return { total: 0, at: () => ({ x: 0, y: 0, heading: 0 }) };
  }
  if (course.length === 1) {
    const only = course[0]!;
    return { total: 0, at: () => ({ x: only.x, y: only.y, heading: 0 }) };
  }
  const lengths = [0];
  for (let i = 1; i < course.length; i++) {
    const prev = course[i - 1]!;
    const curr = course[i]!;
    lengths.push(lengths[i - 1]! + Math.hypot(curr.x - prev.x, curr.y - prev.y));
  }
  const total = lengths[lengths.length - 1]!;
  return {
    total,
    at(fraction) {
      const distance = Math.max(0, Math.min(1, fraction)) * total;
      let i = 1;
      while (i < course.length - 1 && lengths[i]! < distance) i++;
      const a = course[i - 1]!;
      const b = course[i]!;
      const span = lengths[i]! - lengths[i - 1]!;
      const t = span > 0 ? (distance - lengths[i - 1]!) / span : 0;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        heading: Math.atan2(-(b.y - a.y), b.x - a.x),
      };
    },
  };
}

export type MapLabelPlacement = {
  x: number;
  y: number;
  leader: boolean;
};

export type MapLabelNode<Id extends string = string> = {
  id: Id;
  width: number;
  at: Point2D;
};

export type MapLabelSlot = {
  offset: (width: number) => Point2D;
  cost: number;
  leader?: boolean;
};

export type LayoutMapLabelsOptions = {
  labelHeight?: number;
  nodeRadius?: number;
  crowdingRadius?: number;
  passes?: number;
  slots?: readonly MapLabelSlot[];
};

const DEFAULT_LABEL_SLOTS: readonly MapLabelSlot[] = [
  { offset: () => ({ x: 0, y: 3.6 }), cost: 0 },
  { offset: () => ({ x: 0, y: -4.2 }), cost: 0.6 },
  { offset: (width) => ({ x: 1.2 + width / 2, y: 3.8 }), cost: 1, leader: true },
  { offset: (width) => ({ x: -1.2 - width / 2, y: 3.8 }), cost: 1, leader: true },
  { offset: (width) => ({ x: 1.2 + width / 2, y: -4.2 }), cost: 1.5, leader: true },
  { offset: (width) => ({ x: -1.2 - width / 2, y: -4.2 }), cost: 1.5, leader: true },
  { offset: (width) => ({ x: 4.4 + width / 2, y: 0.3 }), cost: 2, leader: true },
  { offset: (width) => ({ x: -5.2 - width / 2, y: 0.3 }), cost: 2, leader: true },
  { offset: () => ({ x: 0, y: 6.2 }), cost: 5, leader: true },
  { offset: () => ({ x: 0, y: -6.8 }), cost: 5, leader: true },
];

type Rect = { x: number; y: number; halfWidth: number; halfHeight: number };

function rectOverlap(a: Rect, b: Rect): number {
  const width =
    Math.min(a.x + a.halfWidth, b.x + b.halfWidth) - Math.max(a.x - a.halfWidth, b.x - b.halfWidth);
  const height =
    Math.min(a.y + a.halfHeight, b.y + b.halfHeight) -
    Math.max(a.y - a.halfHeight, b.y - b.halfHeight);
  return width > 0 && height > 0 ? width * height : 0;
}

function rectAbreast(a: Rect, b: Rect, minGap: number): number {
  const apart = Math.abs(a.x - b.x) - a.halfWidth - b.halfWidth;
  const shared = a.halfHeight + b.halfHeight - Math.abs(a.y - b.y);
  return shared > 0 ? Math.max(0, minGap - Math.max(0, apart)) * shared : 0;
}

function distanceToRect(rect: Rect, point: Point2D): number {
  const dx = Math.max(0, Math.abs(point.x - rect.x) - rect.halfWidth);
  const dy = Math.max(0, Math.abs(point.y - rect.y) - rect.halfHeight);
  return Math.hypot(dx, dy);
}

// Multi-pass greedy placement for node labels avoiding label/node collisions and nearest-node ambiguity.
export function layoutMapLabels<Id extends string = string>(
  nodes: readonly MapLabelNode<Id>[],
  options?: LayoutMapLabelsOptions,
): Map<Id, MapLabelPlacement> {
  const labelHeight = options?.labelHeight ?? 2.7;
  const nodeRadius = options?.nodeRadius ?? 2.2;
  const crowdingRadius = options?.crowdingRadius ?? 16;
  const passes = options?.passes ?? 4;
  const slots = options?.slots ?? DEFAULT_LABEL_SLOTS;

  const crowding = (node: MapLabelNode<Id>) =>
    nodes.filter((other) => Math.hypot(other.at.x - node.at.x, other.at.y - node.at.y) < crowdingRadius)
      .length;
  const order = nodes.toSorted((a, b) => crowding(b) - crowding(a) || a.id.localeCompare(b.id));

  const rectOf = (node: MapLabelNode<Id>, slot: MapLabelSlot): Rect => {
    const offset = slot.offset(node.width);
    return {
      x: node.at.x + offset.x,
      y: node.at.y + offset.y,
      halfWidth: node.width / 2,
      halfHeight: labelHeight * 0.55,
    };
  };

  const chosen = new Map<Id, { slot: MapLabelSlot; rect: Rect }>();
  const score = (node: MapLabelNode<Id>, slot: MapLabelSlot, rect: Rect): number => {
    let total = slot.cost;
    for (const [id, other] of chosen) {
      if (id !== node.id) {
        total += rectOverlap(rect, other.rect) * 5 + rectAbreast(rect, other.rect, labelHeight) * 0.5;
      }
    }
    const own = distanceToRect(rect, node.at);
    for (const other of nodes) {
      if (other.id === node.id) continue;
      const disc: Rect = {
        x: other.at.x,
        y: other.at.y,
        halfWidth: nodeRadius,
        halfHeight: nodeRadius,
      };
      total += rectOverlap(rect, disc) * 4;
      const theirs = distanceToRect(rect, other.at);
      const margin = slot.leader ? 2 : 1.5;
      if (theirs < own + margin) total += (own + margin - theirs) * 6;
    }
    return total;
  };

  for (let pass = 0; pass < passes; pass++) {
    for (const node of order) {
      let best: { slot: MapLabelSlot; rect: Rect; cost: number } | null = null;
      for (const slot of slots) {
        const rect = rectOf(node, slot);
        const value = score(node, slot, rect);
        if (!best || value < best.cost - 1e-6) best = { slot, rect, cost: value };
      }
      if (best) chosen.set(node.id, { slot: best.slot, rect: best.rect });
    }
  }

  return new Map(
    nodes.map((node) => {
      const picked = chosen.get(node.id)!;
      return [
        node.id,
        {
          x: picked.rect.x - node.at.x,
          y: picked.rect.y - node.at.y,
          leader: picked.slot.leader ?? false,
        },
      ];
    }),
  );
}

export type MapNoteItem<Id extends string = string> = {
  id: Id;
  at: Point2D;
  width: number;
  height: number;
  preferCenter?: boolean;
  mustBeVisible?: boolean;
  angles?: readonly number[];
};

export type LayoutMapNotesOptions = {
  gap?: number;
  minReach?: number;
  maxReach?: number;
  step?: number;
  isVisible?: (point: Point2D) => boolean;
};

export const DEFAULT_NOTE_ANGLES: readonly number[] = [
  90, 270, 67.5, 112.5, 292.5, 247.5, 45, 135, 315, 225, 22.5, 157.5, 337.5, 202.5, 0, 180,
];

export const WEST_NOTE_ANGLES: readonly number[] = [
  180, 157.5, 202.5, 135, 225, 112.5, 247.5, 90, 270, 67.5, 292.5, 45, 315, 22.5, 337.5, 0,
];

// Radial non-overlapping placement for map notes/stickers around board anchors, avoiding existing boxes.
export function layoutMapNotes<Id extends string = string>(
  notes: readonly MapNoteItem<Id>[],
  taken: readonly Box2D[],
  options?: LayoutMapNotesOptions,
): Map<Id, Point2D> {
  const gap = options?.gap ?? 0.6;
  const minReach = options?.minReach ?? 2.2;
  const step = options?.step ?? 1.5;
  const isVisible = options?.isVisible ?? (() => true);

  const placed = new Map<Id, Point2D>();
  const blocked: Box2D[] = [...taken];

  const overlapArea = (box: Box2D): number =>
    blocked.reduce((total, other) => {
      const width = (box.width + other.width + gap) / 2 - Math.abs(box.x - other.x);
      const height = (box.height + other.height + gap) / 2 - Math.abs(box.y - other.y);
      return total + (width > 0 && height > 0 ? width * height : 0);
    }, 0);

  for (const note of notes) {
    const maxReach = options?.maxReach ?? minReach + (note.mustBeVisible ? 30 : 16);
    const candidates: Point2D[] = note.preferCenter ? [note.at] : [];
    const angles = note.angles ?? DEFAULT_NOTE_ANGLES;
    for (let reach = minReach; reach <= maxReach; reach += step) {
      for (const degrees of angles) {
        const rad = (degrees * Math.PI) / 180;
        const ux = Math.cos(rad);
        const uy = Math.sin(rad);
        const span = reach + (Math.abs(ux) * note.width) / 2 + (Math.abs(uy) * note.height) / 2;
        candidates.push({ x: note.at.x + ux * span, y: note.at.y + uy * span });
      }
    }

    const inSight = (at: Point2D) =>
      [-0.5, 0, 0.5].every((fx) =>
        [-0.5, 0, 0.5].every((fy) =>
          isVisible({ x: at.x + fx * note.width, y: at.y + fy * note.height }),
        ),
      );

    let best = candidates[0] ?? note.at;
    let least = Number.POSITIVE_INFINITY;
    for (const candidate of candidates) {
      const cost =
        overlapArea({ ...candidate, width: note.width, height: note.height }) +
        (note.mustBeVisible && !inSight(candidate) ? 1e6 : 0);
      if (cost < least) {
        least = cost;
        best = candidate;
      }
      if (cost === 0) break;
    }

    placed.set(note.id, best);
    blocked.push({ ...best, width: note.width, height: note.height });
  }

  return placed;
}

export type RadialArcOptions = {
  /** Distance from the disc center to the nearest arc entry (pixels or scene units). */
  reach: number;
  /** Vertical spacing between consecutive arc entries (default 44). */
  gap?: number;
  /** When true, entries fan out to the left (negative X); otherwise to the right. */
  left?: boolean;
};

/**
 * Places `count` radial action entries along a shallow circular arc beside an anchor disc,
 * with middle entries bowing gently outward so adjacent chips stay readable without overlapping.
 */
export function radialArcLayout(count: number, options: RadialArcOptions): Point2D[] {
  if (count <= 0) return [];
  const gap = options.gap ?? 44;
  const reach = options.reach;
  const left = options.left ?? false;
  const bend = Math.max(reach, ((count - 1) / 2) * gap + 24);
  const out: Point2D[] = [];
  for (let index = 0; index < count; index++) {
    const dy = (index - (count - 1) / 2) * gap;
    const dx = Math.sqrt(Math.max(0, bend * bend - dy * dy)) - (bend - reach);
    out.push({ x: left ? -dx : dx, y: dy });
  }
  return out;
}

export type AnchorSideOptions = {
  marginX?: number;
  marginY?: number;
  /** Optional relative direction of a label or neighbor to keep clear of (positive x = right, positive y = below). */
  avoid?: { x?: number; y?: number };
  /** Forces the horizontal side opposite an already-open companion control (e.g. an open radial ring). */
  oppositeOfLeft?: boolean;
};

/**
 * Chooses which quadrant (`left`, `up`) an anchor-adjacent slip or radial menu should open toward
 * so it stays inside the container bounds and clear of any printed label or companion control.
 */
export function chooseAnchorSide(
  anchor: Point2D,
  container: { width: number; height: number },
  options?: AnchorSideOptions,
): { left: boolean; up: boolean } {
  const marginX = options?.marginX ?? 260;
  const marginY = options?.marginY ?? 200;
  const up =
    anchor.y > container.height - marginY
      ? true
      : anchor.y < marginY
        ? false
        : (options?.avoid?.y ?? 0) > 0;
  if (options?.oppositeOfLeft !== undefined) {
    return { left: !options.oppositeOfLeft, up };
  }
  const left =
    anchor.x > container.width - marginX
      ? true
      : anchor.x < marginX
        ? false
        : (options?.avoid?.x ?? 0) > 0;
  return { left, up };
}
