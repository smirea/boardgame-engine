import { createTabletopSession } from "../browser/session.ts";

export class SvelteTabletopSession {
  state = $state.raw(null);
  status = $state("connecting");
  peers = $state.raw([]);
  cursors = $state.raw({});
  drawings = $state.raw({});
  pings = $state.raw([]);
  uiPings = $state.raw([]);
  notice = $state(null);
  fatal = $state(null);
  errorCode = $state(null);
  replaced = $state(false);
  saveMeta = $state.raw(null);

  session;
  #unsub;

  constructor(config) {
    this.session = createTabletopSession(config);
    this.#sync();
    this.#unsub = this.session.subscribe(() => this.#sync());
  }

  #sync() {
    const snap = this.session.snapshot;
    this.state = snap.state;
    this.status = snap.status;
    this.peers = snap.peers;
    this.cursors = snap.cursors;
    this.drawings = snap.drawings;
    this.pings = snap.pings;
    this.uiPings = snap.uiPings;
    this.notice = snap.notice;
    this.fatal = snap.fatal;
    this.errorCode = snap.errorCode;
    this.replaced = snap.replaced;
    this.saveMeta = snap.saveMeta;
  }

  get selfId() {
    return this.session.selfId;
  }

  get isHost() {
    return this.session.isHost;
  }

  get online() {
    return this.status === "connected";
  }

  explain(cmd) {
    return this.session.explain(cmd);
  }

  send(cmd) {
    return this.session.send(cmd);
  }

  pointer(presence) {
    this.session.pointer(presence);
  }

  stroke(id, point) {
    this.session.stroke(id, point);
  }

  redraw(player, strokes) {
    this.session.redraw(player, strokes);
  }

  clearMyDrawings() {
    this.session.clearMyDrawings();
  }

  ping(point) {
    this.session.ping(point);
  }

  pingUi(targets) {
    this.session.pingUi(targets);
  }

  save() {
    return this.session.save();
  }

  exportSave() {
    return this.session.exportSave();
  }

  exportRecord() {
    return this.session.exportRecord();
  }

  importSave(raw) {
    this.session.importSave(raw);
  }

  debugApi() {
    return this.session.debugApi();
  }

  close() {
    this.#unsub();
    this.session.close();
  }
}
