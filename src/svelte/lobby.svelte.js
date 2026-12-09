import { createLobbyClient } from "../browser/lobby.ts";

export class SvelteLobby {
  selfId;
  name = $state("");
  status = $state("connecting");
  rooms = $state.raw([]);
  peers = $state.raw([]);
  cursors = $state.raw({});
  drawings = $state.raw({});
  pings = $state.raw([]);

  client;
  #unsub;

  constructor(config) {
    this.client = createLobbyClient(config);
    this.selfId = this.client.snapshot.selfId;
    this.#sync();
    this.#unsub = this.client.subscribe(() => this.#sync());
  }

  #sync() {
    const snap = this.client.snapshot;
    this.name = snap.name;
    this.status = snap.status;
    this.rooms = snap.rooms;
    this.peers = snap.peers;
    this.cursors = snap.cursors;
    this.drawings = snap.drawings;
    this.pings = snap.pings;
  }

  setName(name) {
    this.client.setName(name);
  }

  pointer(presence) {
    this.client.pointer(presence);
  }

  stroke(id, point) {
    this.client.stroke(id, point);
  }

  redraw(player, strokes) {
    this.client.redraw(player, strokes);
  }

  clearMyDrawings() {
    this.client.clearMyDrawings();
  }

  ping(point) {
    this.client.ping(point);
  }

  flush() {
    this.client.flush();
  }

  close() {
    this.#unsub();
    this.client.close();
  }
}
