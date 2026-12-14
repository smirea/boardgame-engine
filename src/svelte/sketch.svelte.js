import { SketchStore } from "../core/sketch.ts";

export class SvelteSketch {
  drawings = $state.raw({});
  pings = $state.raw([]);
  uiPings = $state.raw([]);

  store;
  #unsub;

  constructor(options) {
    this.store = new SketchStore(options);
    this.#unsub = this.store.subscribe((snap) => {
      this.drawings = snap.drawings;
      this.pings = snap.pings;
      this.uiPings = snap.uiPings;
    });
  }

  restore(drawings) {
    this.store.restore(drawings);
  }

  stroke(id, point) {
    this.store.stroke(id, point);
  }

  redraw(player, strokes) {
    this.store.redraw(player, strokes);
  }

  clearMine(options) {
    this.store.clearMine(options);
  }

  clearAll() {
    this.store.clearAll();
  }

  ping(point) {
    this.store.ping(point);
  }

  pingUi(targets) {
    this.store.pingUi(targets);
  }

  receive(msg) {
    this.store.receive(msg);
  }

  flush() {
    this.store.flush();
  }

  whole() {
    return this.store.whole();
  }

  dispose() {
    this.#unsub();
    this.store.dispose();
  }
}
