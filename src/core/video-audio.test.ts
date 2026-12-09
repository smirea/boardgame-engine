import { describe, expect, test } from "bun:test";
import { encodeWav16, masterVideoMix, mixSplicedVoices, StereoBus } from "./video-audio.ts";
import { createVideoTimeline } from "./video-timeline.ts";

describe("video-audio", () => {
  test("StereoBus ring-buffer reverb stays strictly bounded, decays cleanly, and diffuses stereo", () => {
    const sr = 8000;
    const bus = new StereoBus(sr * 2, sr);
    for (let i = 0; i < 40; i++) {
      bus.add(i, 0.8, -0.8, 0.9);
    }
    const { left, right } = bus.renderReverb(0.4, 0.32);

    let maxAbs = 0;
    let rightTailEnergy = 0;
    let endTailEnergy = 0;
    for (let i = 0; i < left.length; i++) {
      const l = left[i]!;
      const r = right[i]!;
      expect(Number.isFinite(l)).toBe(true);
      expect(Number.isFinite(r)).toBe(true);
      const a = Math.max(Math.abs(l), Math.abs(r));
      if (a > maxAbs) maxAbs = a;
      if (i >= 400 && i < 3000) rightTailEnergy += r * r;
      if (i >= left.length - 800) endTailEnergy += l * l + r * r;
    }

    expect(maxAbs).toBeLessThan(2.5);
    expect(rightTailEnergy).toBeGreaterThan(0.01);
    expect(endTailEnergy).toBeLessThan(0.001);
  });

  test("mixSplicedVoices splices, resamples, and applies click-free edge fades", () => {
    const tl = createVideoTimeline<"a">(30)
      .shot({ id: "a", code: "01", title: "A", durationMs: 2000, meta: {} })
      .voice({
        id: "clip",
        src: "/v.mp3",
        speaker: "mara",
        speakerLabel: "Captain Mara",
        quote: "Test",
        clipStartSec: 0.2,
        clipEndSec: 0.7,
        at: 500,
        fadeInMs: 50,
        fadeOutMs: 50,
      })
      .build();

    const srcSr = 4000;
    const mono = new Float32Array(srcSr);
    for (let i = 0; i < mono.length; i++) mono[i] = Math.sin((2 * Math.PI * 220 * i) / srcSr);

    const outSr = 8000;
    const mixed = mixSplicedVoices(tl.voices, new Map([["/v.mp3", { sampleRate: srcSr, mono }]]), outSr * 2, outSr);

    // Silent before start (500ms = sample 4000) and faded at boundary
    expect(mixed.left[1000]!).toBe(0);
    expect(Math.abs(mixed.left[4000]!)).toBeLessThan(0.01);
    // Audible in middle of splice (750ms = sample 6000)
    let midEnergy = 0;
    for (let i = 5500; i < 6500; i++) midEnergy += mixed.left[i]! * mixed.left[i]!;
    expect(midEnergy).toBeGreaterThan(10);
  });

  test("masterVideoMix omits absent stems, normalizes peaks, and encodeWav16 writes valid RIFF PCM", () => {
    const sr = 8000;
    const len = 1600;
    const music = { left: new Float32Array(len), right: new Float32Array(len) };
    for (let i = 0; i < len; i++) {
      music.left[i] = Math.sin((2 * Math.PI * 440 * i) / sr) * 2.0;
      music.right[i] = Math.cos((2 * Math.PI * 440 * i) / sr) * 2.0;
    }

    const rendered = masterVideoMix({ sampleRate: sr, music, fadeOutSec: 0.05 });
    expect(rendered.stems.music.left.length).toBe(len);
    expect(rendered.stems.sfx).toBeUndefined();
    expect(rendered.stems.voice).toBeUndefined();

    let peak = 0;
    for (let i = 0; i < len; i++) {
      peak = Math.max(peak, Math.abs(rendered.left[i]!), Math.abs(rendered.right[i]!));
    }
    expect(peak).toBeLessThanOrEqual(0.9);
    expect(peak).toBeGreaterThan(0.8);
    expect(Math.abs(rendered.left[len - 1]!)).toBeLessThan(0.05);

    const wav = encodeWav16(rendered);
    expect(wav.byteLength).toBe(44 + len * 4);
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(sr);
    expect(view.getUint32(40, true)).toBe(len * 4);
  });
});
