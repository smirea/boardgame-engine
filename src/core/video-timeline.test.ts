import { describe, expect, test } from "bun:test";
import { cameraPose3D, createVideoTimeline } from "./video-timeline.ts";

describe("createVideoTimeline", () => {
  test("chains shots sequentially, resolves shot-anchored references, and queries via binary search", () => {
    const tl = createVideoTimeline<"open" | "mid" | "end", { scene: string }, { kind: string }, { tag: string }>(30)
      .shot({
        id: "open",
        code: "SHOT 01",
        title: "Opening",
        durationMs: 2000,
        camera: [
          { t: 0, pose: cameraPose3D([0, 10, 20], [0, 0, 0]) },
          { t: 1, pose: cameraPose3D([10, 20, 30], [2, 0, -4]), ease: "linear" },
        ],
        meta: { scene: "alpha" },
      })
      .shot({
        id: "mid",
        code: "SHOT 02",
        title: "Middle",
        durationMs: 1500,
        meta: { scene: "beta" },
      })
      .shot({
        id: "end",
        code: "SHOT 03",
        title: "Finale",
        durationMs: 1000,
        meta: { scene: "gamma" },
      })
      .voice({
        id: "v1",
        src: "/voices/a.mp3",
        speaker: "mara",
        speakerLabel: "Captain Mara",
        quote: "Hold the line.",
        clipStartSec: 1.0,
        clipEndSec: 2.2,
        at: { shot: "mid", offsetMs: 100 },
        duckMusic: 0.3,
      })
      .cue({
        id: "blast",
        kind: "explosion",
        at: { shot: "mid", offsetMs: 500 },
        durationMs: 1000,
        shake: 1.2,
        flash: 0.8,
        flashTone: "warm",
        payload: { kind: "crater" },
      })
      .span({
        id: "flight",
        track: "vehicle",
        at: { shot: "open", offsetMs: 500 },
        durationMs: 1000,
        ease: "linear",
        payload: { tag: "airliner" },
      })
      .superCard({
        id: "s1",
        kicker: "DAY 1",
        headline: "THE GRID FALLS",
        at: { shot: "open", offsetMs: 200 },
        durationMs: 1200,
      })
      .build();

    tl.validate();
    expect(tl.durationMs).toBe(4500);
    expect(tl.totalFrames).toBe(135);
    expect(tl.shotAt(0).id).toBe("open");
    expect(tl.shotAt(1999).id).toBe("open");
    expect(tl.shotAt(2000).id).toBe("mid");
    expect(tl.shotAt(3500).id).toBe("end");
    expect(tl.shotAt(99_999).id).toBe("end");

    const midCam = tl.sampleCamera3D(1000);
    expect(midCam.position).toEqual([5, 15, 25]);
    expect(midCam.target).toEqual([1, 0, -2]);

    const voice = tl.voices[0]!;
    expect(voice.startMs).toBe(2100);
    expect(voice.endMs).toBe(3300);
    expect(voice.label).toBe("Mara");
    expect(tl.activeVoices(2500).map((v) => v.id)).toEqual(["v1"]);
    expect(tl.activeVoices(1500)).toEqual([]);

    expect(tl.activeCues(3000, "explosion")[0]?.progress).toBeCloseTo(0.5, 5);
    expect(tl.activeSpans(1000, "vehicle")[0]?.progress).toBeCloseTo(0.5, 5);
    expect(tl.activeSuper(800)?.opacity).toBeCloseTo(1, 3);
    expect(tl.flashAt(2500).opacity).toBeCloseTo(0.8, 3);
    expect(tl.flashAt(2960).opacity).toBe(0);
  });

  test("rejects unknown shot references and colliding spoken voice lines while allowing SFX overlaps", () => {
    expect(() =>
      createVideoTimeline<"a">(30)
        .shot({ id: "a", code: "01", title: "A", durationMs: 2000, meta: {} })
        .cue({ id: "bad", kind: "x", at: { shot: "missing" as "a" }, durationMs: 200 })
        .build(),
    ).toThrow(/unknown shot/);

    const colliding = createVideoTimeline<"a">(30)
      .shot({ id: "a", code: "01", title: "A", durationMs: 4000, meta: {} })
      .voice({
        id: "v1",
        src: "/v1.mp3",
        speaker: "a",
        speakerLabel: "A",
        quote: "One",
        clipStartSec: 0,
        clipEndSec: 1.5,
        at: 500,
      })
      .voice({
        id: "v2",
        src: "/v2.mp3",
        speaker: "b",
        speakerLabel: "B",
        quote: "Two",
        clipStartSec: 0,
        clipEndSec: 1.0,
        at: 1200,
      })
      .build();

    expect(() => colliding.validate()).toThrow(/collide/);

    const withSfx = createVideoTimeline<"a">(30)
      .shot({ id: "a", code: "01", title: "A", durationMs: 4000, meta: {} })
      .voice({
        id: "v1",
        src: "/v1.mp3",
        speaker: "a",
        speakerLabel: "A",
        quote: "One",
        clipStartSec: 0,
        clipEndSec: 1.5,
        at: 500,
      })
      .voice({
        id: "scream",
        src: "/scream.mp3",
        speaker: "sfx",
        speakerLabel: "SCREAM",
        quote: "SFX",
        clipStartSec: 0,
        clipEndSec: 0.8,
        at: 800,
        isSfx: true,
      })
      .build();

    expect(() => withSfx.validate()).not.toThrow();
  });

  test("precomputed duck envelope matches point-wise musicDuckAt across attack, sustain, and release", () => {
    const tl = createVideoTimeline<"a">(30)
      .shot({ id: "a", code: "01", title: "A", durationMs: 3000, meta: {} })
      .voice({
        id: "v1",
        src: "/v1.mp3",
        speaker: "a",
        speakerLabel: "A",
        quote: "Speak",
        clipStartSec: 0,
        clipEndSec: 1.0,
        at: 1000,
        duckMusic: 0.25,
      })
      .build();

    const sr = 1000;
    const env = tl.computeDuckEnvelope(sr);
    expect(env.length).toBe(3000);
    for (const ms of [0, 500, 955, 1000, 1500, 2000, 2140, 2500, 2999]) {
      expect(env[ms]!).toBeCloseTo(tl.musicDuckAt(ms / 1000), 2);
    }
    expect(env[500]!).toBe(1);
    expect(env[1500]!).toBeCloseTo(0.25, 3);
    expect(env[2500]!).toBe(1);
  });
});
