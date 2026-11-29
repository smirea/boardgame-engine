import { SketchStore } from "../core/sketch.ts";
import type {
  MapPing,
  Point2D,
  SketchMsg,
  SketchStoreOptions,
  Stroke,
  UiPing,
} from "../core/sketch.ts";

export class SvelteSketch {
  drawings = $state.raw<Readonly<Record<string, readonly Stroke[]>>>({});
  pings = $state.raw<readonly MapPing[]>([]);
  uiPings = $state.raw<readonly UiPing[]>([]);

  readonly store: SketchStore;
  readonly #unsub: () => void;

  constructor(options: SketchStoreOptions) {
    this.store = new SketchStore(options);
    this.#unsub = this.store.subscribe((snap) => {
      this.drawings = snap.drawings;
      this.pings = snap.pings;
      this.uiPings = snap.uiPings;
    });
  }

  restore(drawings: Record<string, Stroke[]>): void {
    this.store.restore(drawings);
  }

  stroke(id: string, point: Point2D): void {
    this.store.stroke(id, point);
  }

  redraw(player: string, strokes: Stroke[]): void {
    this.store.redraw(player, strokes);
  }

  clearMine(): void {
    this.store.clearMine();
  }

  clearAll(): void {
    this.store.clearAll();
  }

  ping(point: Point2D): void {
    this.store.ping(point);
  }

  pingUi(targets: readonly string[]): void {
    this.store.pingUi(targets);
  }

  receive(msg: SketchMsg): void {
    this.store.receive(msg);
  }

  flush(): void {
    this.store.flush();
  }

  whole(): Extract<SketchMsg, { t: "strokes" }>[] {
    return this.store.whole();
  }

  dispose(): void {
    this.#unsub();
    this.store.dispose();
  }
}
