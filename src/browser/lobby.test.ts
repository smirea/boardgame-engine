import { describe, expect, test } from "bun:test";
import {
  createHost,
  createMemoryTransport,
  joinRoom,
  peerId,
} from "@stefan.inc/game-networking";
import { buildLobbyRoomInfo } from "../core/lobby.ts";
import { createLobbyClient } from "./lobby.ts";

async function settle(turns = 25): Promise<void> {
  for (let i = 0; i < turns; i++) await new Promise((resolve) => setImmediate(resolve));
}

describe("open lobby client", () => {
  test("everyone in the lobby sees open games with lock status and player names, shares background drawings, and stops talking to the lobby on close", async () => {
    const transport = createMemoryTransport();

    const makeLobby = (id: string, name: string) =>
      createLobbyClient({
        selfId: id,
        name,
        transport,
        canvasStateDebounceMs: 1,
        joinCanvasRoom: (opts) =>
          joinRoom({
            room: opts.room,
            selfId: peerId(opts.selfId),
            name: opts.name,
            transport,
            parseMsg: opts.parseMsg,
            parsePresence: opts.parsePresence,
            parseState: opts.parseState,
          }),
      });

    const alice = makeLobby("alice-tab", "Alice");
    const bob = makeLobby("bob-tab", "Bob");
    await settle();

    // Both see each other's names in the lobby roster.
    expect(alice.snapshot.peers.map((p) => p.name).sort()).toEqual(["Alice", "Bob"]);
    expect(bob.snapshot.peers.map((p) => p.name).sort()).toEqual(["Alice", "Bob"]);

    // Live rename updates everyone in the lobby.
    bob.setName("Bobby");
    await settle();
    expect(alice.snapshot.peers.map((p) => p.name).sort()).toEqual(["Alice", "Bobby"]);

    // Drawing in the lobby background reaches everyone, including late joiners and across host departure.
    alice.stroke("s1", { x: 100, y: 200 });
    alice.stroke("s1", { x: 250, y: 300 });
    alice.flush();
    await settle();
    expect(bob.snapshot.drawings["alice-tab"]?.[0]?.points).toEqual([
      { x: 100, y: 200 },
      { x: 250, y: 300 },
    ]);

    const carol = makeLobby("carol-tab", "Carol");
    await settle();
    expect(carol.snapshot.drawings["alice-tab"]?.[0]?.points).toEqual([
      { x: 100, y: 200 },
      { x: 250, y: 300 },
    ]);

    // Alice leaves the lobby to host a password-protected game room.
    alice.close();
    const gameHost = createHost({
      selfId: peerId("alice"),
      name: "Alice",
      room: "KQXM",
      password: "secret",
      transport,
      parseMsg: (raw) => raw,
      parsePresence: (raw) => raw,
    });
    gameHost.publish(
      buildLobbyRoomInfo({
        title: "Friday Campaign",
        hostName: "Alice",
        players: ["Alice"],
        maxPlayers: 4,
        status: "Prologue · Lobby",
      }),
    );
    await settle();

    // Lobby automatically migrated host (Bob/Carol still share drawings and Alice is gone from lobby roster).
    expect(bob.snapshot.peers.map((p) => p.name).sort()).toEqual(["Bobby", "Carol"]);
    expect(bob.snapshot.rooms).toEqual([
      {
        room: "KQXM",
        host: "alice",
        locked: true,
        info: {
          title: "Friday Campaign",
          hostName: "Alice",
          players: ["Alice"],
          maxPlayers: 4,
          status: "Prologue · Lobby",
        },
      },
    ]);

    // Bob's new drawing after Alice left reaches Carol, and Alice (now in her own game) does not receive lobby strokes.
    bob.stroke("s2", { x: 400, y: 500 });
    bob.flush();
    await settle();
    expect(carol.snapshot.drawings["bob-tab"]?.[0]?.points).toEqual([{ x: 400, y: 500 }]);

    gameHost.close();
    bob.close();
    carol.close();
  });
});
