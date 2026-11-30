// Read-only reactive session stub so a live game screen can render any frame of a recording unchanged.
export class ReplaySession {
  state = $state.raw(null);
  status = "connected";
  peers = [];
  cursors = {};
  drawings = {};
  pings = [];
  uiPings = [];
  notice = null;
  fatal = null;
  replaced = false;
  isHost = false;
  online = true;
  selfId;
  #toSave;

  constructor(options) {
    this.selfId = options?.selfId ?? "";
    this.#toSave = options?.toSave;
  }

  explain() {
    return "Replay mode is read-only";
  }

  send() {
    return "Replay mode is read-only";
  }

  pointer() {}
  stroke() {}
  redraw() {}
  clearMyDrawings() {}
  ping() {}
  pingUi() {}
  importSave() {}

  save() {
    if (this.state === null) return null;
    return this.#toSave ? this.#toSave(this.state) : this.state;
  }

  exportSave() {
    return JSON.stringify(this.save());
  }

  exportRecord() {
    return Promise.resolve(null);
  }

  close() {}
}
