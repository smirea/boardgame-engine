import { PerspectiveCamera, Vector3 } from "three";

export type BoardBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

export type KeepClear = {
  bounds: BoardBounds;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export type CameraPlacement = {
  position: Vector3;
  target: Vector3;
  distance: number;
};

export const DEFAULT_TILT = 0.3;

// Computes a tilted perspective camera placement showing all of `bounds` while keeping `keep.bounds` clear of edge HUD panels.
export function fitBoard(
  bounds: BoardBounds,
  aspect: number,
  fov: number,
  tilt = DEFAULT_TILT,
  keep?: KeepClear,
): CameraPlacement {
  const probe = new PerspectiveCamera(fov, aspect, 1, 2000);
  const centreX = (bounds.minX + bounds.maxX) / 2;
  const corners = [
    [bounds.minX, bounds.minZ],
    [bounds.maxX, bounds.minZ],
    [bounds.minX, bounds.maxZ],
    [bounds.maxX, bounds.maxZ],
  ] as const;
  const point = new Vector3();

  let shiftX = 0;
  const place = (distance: number, targetZ: number) => {
    probe.position.set(
      centreX + shiftX,
      distance * Math.cos(tilt),
      targetZ + distance * Math.sin(tilt),
    );
    probe.lookAt(centreX + shiftX, 0, targetZ);
    probe.updateMatrixWorld();
    probe.updateProjectionMatrix();
  };
  const edgeY = (z: number) => point.set(centreX, 0, z).project(probe).y;

  // In projected coordinates +1 is the top. Centre the kept area between
  // the two insets so a deep hand doesn't also reserve that much sky.
  const centreY = keep ? keep.bottom - keep.top : 0;
  const vertical = centreY ? keep!.bounds : bounds;
  const centre = (distance: number) => {
    let low = bounds.minZ;
    let high = bounds.maxZ;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      place(distance, mid);
      if (edgeY(vertical.minZ) + edgeY(vertical.maxZ) > 2 * centreY) high = mid;
      else low = mid;
    }
    return (low + high) / 2;
  };

  const kept = keep
    ? ([
        [keep.bounds.minX, keep.bounds.minZ],
        [keep.bounds.maxX, keep.bounds.minZ],
        [keep.bounds.minX, keep.bounds.maxZ],
        [keep.bounds.maxX, keep.bounds.maxZ],
      ] as const)
    : [];

  const halfWidth = (distance: number) => distance * Math.tan((fov * Math.PI) / 360) * aspect;
  const fits = (distance: number) => {
    shiftX = 0;
    const targetZ = centre(distance);
    place(distance, targetZ);
    if (keep && keep.left !== keep.right) {
      for (let i = 0; i < 4; i++) {
        const xs = kept.map(([x, z]) => point.set(x, 0, z).project(probe).x);
        const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
        shiftX += (middle - (keep.left - keep.right)) * halfWidth(distance);
        place(distance, targetZ);
      }
    }
    const sheet = corners.every(([x, z]) => {
      point.set(x, 0, z).project(probe);
      return Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1;
    });
    return (
      sheet &&
      kept.every(([x, z]) => {
        point.set(x, 0, z).project(probe);
        return (
          point.x >= -1 + 2 * keep!.left &&
          point.x <= 1 - 2 * keep!.right &&
          point.y >= -1 + 2 * keep!.bottom &&
          point.y <= 1 - 2 * keep!.top
        );
      })
    );
  };

  let near = 20;
  let far = 1200;
  for (let i = 0; i < 28; i++) {
    const mid = (near + far) / 2;
    if (fits(mid)) far = mid;
    else near = mid;
  }
  fits(far);
  return {
    position: probe.position.clone(),
    target: new Vector3(centreX + shiftX, 0, probe.position.z - far * Math.sin(tilt)),
    distance: far,
  };
}

// Places the camera at `distance` so board coordinate `at` projects onto screen fraction `spot` (0..1 from top-left).
export function focusBoard(
  at: { x: number; z: number },
  spot: { x: number; y: number },
  aspect: number,
  fov: number,
  distance: number,
  tilt = DEFAULT_TILT,
): CameraPlacement {
  const probe = new PerspectiveCamera(fov, aspect, 1, 2000);
  const target = new Vector3(at.x, 0, at.z);
  const point = new Vector3();
  const want = { x: spot.x * 2 - 1, y: 1 - spot.y * 2 };
  const project = (x: number, z: number) => {
    probe.position.set(x, distance * Math.cos(tilt), z + distance * Math.sin(tilt));
    probe.lookAt(x, 0, z);
    probe.updateMatrixWorld();
    probe.updateProjectionMatrix();
    return point.set(at.x, 0, at.z).project(probe);
  };
  for (let i = 0; i < 6; i++) {
    const now = project(target.x, target.z).clone();
    const stepX = project(target.x + 1, target.z).x - now.x;
    const stepZ = project(target.x, target.z + 1).y - now.y;
    target.x += (want.x - now.x) / stepX;
    target.z += (want.y - now.y) / stepZ;
  }
  project(target.x, target.z);
  return { position: probe.position.clone(), target, distance };
}

export function screenOf(
  view: { position: Vector3; target: Vector3 },
  aspect: number,
  fov: number,
): (at: { x: number; z: number }) => { x: number; y: number } {
  const probe = new PerspectiveCamera(fov, aspect, 1, 2000);
  probe.position.copy(view.position);
  probe.lookAt(view.target);
  probe.updateMatrixWorld();
  probe.updateProjectionMatrix();
  const point = new Vector3();
  return (at) => {
    point.set(at.x, 0, at.z).project(probe);
    return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
  };
}
