import { describe, expect, test } from "bun:test";
import { createHost, createMemoryTransport, joinHost, peerId } from "@stefan.inc/game-networking";
import { createStackEngine } from "../core/stack.ts";
import {
  createTabletopSession,
  parseCursorPresence,
  parseTabletopWireMsg,
} from "./session.ts";
import type { TabletopWireMsg } from "./session.ts";

type Frame = { readonly t: "wait" };
type State = { stack: Frame[]; score: number };
type Cmd = { type: "ADD"; amount: number };

const isCmd = (raw: unknown): raw is Cmd =>
  typeof raw === "object" &&
  raw !== null &&
  (raw as Record<string, unknown>)["type"] === "ADD" &&
  typeof (raw as Record<string, unknown>)["amount"] === "number";

const engine = createStackEngine<State, Frame, Cmd>({
  getStack: (s) => s.stack,
  isWait: () => true,
  runAuto: () => {},
  check: (_s, cmd) => (cmd.amount <= 0 ? "Amount must be positive" : null),
  apply: (draft, cmd) => {
    draft.score += cmd.amount;
  },
});

async function drainMicrotasks(turns = 16): Promise<void> {
  for (let i = 0; i < turns; i++) await Promise.resolve();
}

describe("tabletop session over game-networking", () => {
  test("host and peer sync state, commands, rejections, live drawings, late-join draw-ask, pings, and recording export", async () => {
    const transport = createMemoryTransport();
    const parseMsg = (raw: unknown) => parseTabletopWireMsg<Cmd, State>(raw, isCmd);

    const engineSession = engine.createSession({ stack: [{ t: "wait" }], score: 0 });
    const hostNet = createHost<TabletopWireMsg<Cmd, State>, ReturnType<typeof parseCursorPresence>, State>({
      selfId: peerId("host"),
      name: "Host",
      transport,
      parseMsg,
      parsePresence: parseCursorPresence,
    });
    const host = createTabletopSession<State, State, Cmd>({
      selfId: "host",
      isHost: true,
      net: hostNet,
      hostNet,
      initialState: engineSession.state,
      explain: (state, cmd) => engine.check(state, cmd),
      applyOnHost: (cmd) => {
        const res = engineSession.dispatch(cmd);
        return res.ok ? { ok: true, state: res.state } : { ok: false, error: res.error };
      },
      toSave: (state) => state,
      loadSave: (raw) => {
        const next = raw as State;
        engineSession.replaceState(next);
        return next;
      },
    });

    // Host draws before peer joins so `draw-ask` must restore strokes on connect.
    host.stroke("s1", { x: 10, y: 20 });
    host.stroke("s1", { x: 30, y: 40 });
    host.sketch.flush();

    const peerNet = joinHost<TabletopWireMsg<Cmd, State>, ReturnType<typeof parseCursorPresence>, State>({
      selfId: peerId("peer"),
      name: "Peer",
      transport,
      parseMsg,
      parsePresence: parseCursorPresence,
      parseState: (raw) => raw as State,
    });
    const peer = createTabletopSession<State, State, Cmd>({
      selfId: "peer",
      isHost: false,
      net: peerNet,
      explain: (state, cmd) => engine.check(state, cmd),
      toSave: (state) => state,
    });

    await drainMicrotasks();

    expect(peer.snapshot.state?.score).toBe(0);
    expect(peer.snapshot.drawings["host"]?.[0]?.points).toEqual([
      { x: 10, y: 20 },
      { x: 30, y: 40 },
    ]);

    peer.send({ type: "ADD", amount: 5 });
    await drainMicrotasks();
    expect(host.snapshot.state?.score).toBe(5);
    expect(peer.snapshot.state?.score).toBe(5);

    peer.send({ type: "ADD", amount: -1 });
    await drainMicrotasks();
    expect(peer.snapshot.notice?.text).toBe("Amount must be positive");

    peer.ping({ x: 4, y: 8 });
    peer.pingUi(["card:c1"]);
    await drainMicrotasks();
    expect(host.snapshot.pings.length).toBe(1);
    expect(host.snapshot.uiPings[0]?.targets).toEqual(["card:c1"]);

    const exported = await peer.exportRecord();
    expect(exported).not.toBeNull();
    expect(JSON.parse(exported!).steps.length).toBe(1);

    const dbg = host.debugApi();
    dbg.checkpoint("score-5");
    host.send({ type: "ADD", amount: 10 });
    expect(host.snapshot.state?.score).toBe(15);
    dbg.restore("score-5");
    expect(host.snapshot.state?.score).toBe(5);

    peer.close();
    host.close();
  });
});
