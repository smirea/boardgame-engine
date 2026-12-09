import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  encodeWav16,
  VIDEO_AUDIO_SAMPLE_RATE,
  type DecodedAudioClip,
  type RenderedVideoAudio,
} from "../core/video-audio.ts";

export type VideoKeyframeSpec = readonly [name: string, timeMs: number];

export type ExportTrailerVideoOptions = {
  /** Absolute path to the repository root (used to resolve relative paths and spawn dev server). */
  repoRoot: string;
  /** Total duration of the trailer in milliseconds. */
  durationMs: number;
  /** Target video frame rate (default: 30). */
  fps?: number;
  /** CSS viewport width before `scale` DPR (default: 1280). */
  width?: number;
  /** CSS viewport height before `scale` DPR (default: 720). */
  height?: number;
  /** Device pixel ratio applied to viewport (`1.5` on 1280×720 produces 1920×1080 Full HD). */
  scale?: number;
  /** Route loaded in capture mode (default: `/debug/trailer?capture=1`). */
  route?: string;
  /** Existing running UI server origin. If omitted, spawns a temporary Vite dev server. */
  url?: string;
  /**
   * Command used to launch the temporary dev server when `url` is omitted.
   * Any `{port}` token is replaced with the selected ephemeral port.
   */
  devCommand?: readonly string[];
  /** Output MP4 file path (relative to `repoRoot` or absolute). */
  outPath: string;
  /** Optional lossless PNG poster file path. */
  posterPath?: string;
  /** Timestamp in milliseconds captured for the poster PNG (default: `Math.max(0, durationMs - 1500)`). */
  posterTimeMs?: number;
  /** When set, skips video encoding and writes lossless PNG keyframes into this directory. */
  keyframesOnlyDir?: string;
  /** Director keyframe list `[name, timeMs]` captured when `keyframesOnlyDir` is set. */
  keyframes?: readonly VideoKeyframeSpec[];
  /** Directory holding static audio assets referenced by `voiceSrcs` (default: `<repoRoot>/apps/ui/static`). */
  staticDir?: string;
  /** Unique static audio asset URLs (e.g. `/voices/01_01_01.mp3`) decoded for `renderAudio`. */
  voiceSrcs?: readonly string[];
  /** Renders the complete 48 kHz stereo trailer mix from decoded voice clips. */
  renderAudio: (
    decoded: ReadonlyMap<string, DecodedAudioClip>,
    sampleRate: number,
  ) => RenderedVideoAudio;
  sampleRate?: number;
  /**
   * Capture piped video frames as lossless PNG instead of high-quality JPEG (`quality: 96`).
   * JPEG q=96 is 3–5× faster and visually indistinguishable after H.264 4:2:0 encoding.
   * Poster and `--keyframes-only` captures are always lossless PNG.
   */
  losslessFrames?: boolean;
  jpegQuality?: number;
  crf?: number;
  preset?: string;
  maxrate?: string;
  bufsize?: string;
  softwareGl?: boolean;
  warmupMs?: number;
  stepTimeoutMs?: number;
  tempPrefix?: string;
};

export type ExportTrailerVideoResult = {
  mode: "video" | "keyframes";
  outPath?: string;
  posterPath?: string;
  bytes?: number;
  framesRendered: number;
  elapsedMs: number;
};

export type TrailerExportCliConfig = {
  /** Human-readable title shown in `--help` usage banner. */
  title: string;
  repoRoot: string;
  durationMs: number;
  defaultFps?: number;
  defaultOut?: string;
  defaultPoster?: string;
  posterTimeMs?: number;
  keyframes?: readonly VideoKeyframeSpec[];
  route?: string;
  staticDir?: string;
  devCommand?: readonly string[];
  voiceSrcs?: readonly string[];
  renderAudio: ExportTrailerVideoOptions["renderAudio"];
  defaultCrf?: number;
  defaultMaxrate?: string;
  defaultBufsize?: string;
  tempPrefix?: string;
};

type CdpResponse = {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string; code: number };
};

type PendingCdp = {
  resolve: (value: Record<string, unknown>) => void;
  reject: (error: Error) => void;
};

class CdpClient {
  #socket: WebSocket;
  #nextId = 0;
  #pending = new Map<number, PendingCdp>();
  onEvent: (method: string, params: Record<string, unknown>) => void = () => {};

  private constructor(socket: WebSocket) {
    this.#socket = socket;
    socket.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data)) as CdpResponse;
      if (msg.id === undefined) {
        if (msg.method) this.onEvent(msg.method, msg.params ?? {});
        return;
      }
      const p = this.#pending.get(msg.id);
      this.#pending.delete(msg.id);
      if (msg.error) p?.reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else p?.resolve(msg.result ?? {});
    });
  }

  static connect(url: string): Promise<CdpClient> {
    return new Promise((done, fail) => {
      const socket = new WebSocket(url);
      socket.addEventListener("open", () => done(new CdpClient(socket)));
      socket.addEventListener("error", () =>
        fail(new Error(`Could not connect to Chrome CDP at ${url}`)),
      );
    });
  }

  send(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
  ): Promise<Record<string, unknown>> {
    const id = ++this.#nextId;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  close(): void {
    this.#socket.close();
  }
}

function findChromeBinary(): string {
  const found = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find((p): p is string => Boolean(p && existsSync(p)));
  if (!found) throw new Error("No Chrome binary found. Set CHROME_PATH.");
  return found;
}

async function waitForHttp(
  url: string,
  timeoutMs: number,
  proc?: Bun.Subprocess | null,
): Promise<{ exited: boolean }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (proc && proc.exitCode !== null) return { exited: true };
    try {
      const res = await fetch(url);
      if (res.ok) return { exited: false };
    } catch {
      // poll until server listens
    }
    await Bun.sleep(150);
  }
  throw new Error(`Timed out waiting for UI server at ${url}`);
}

/**
 * Decodes every unique static audio clip referenced by a trailer timeline into mono Float32 PCM
 * in parallel using `ffmpeg`. Fails fast if any referenced asset is missing on disk.
 */
export async function decodeAudioClipsWithFfmpeg(options: {
  ffmpegPath: string;
  staticDir: string;
  srcs: readonly string[];
  sampleRate?: number;
}): Promise<Map<string, DecodedAudioClip>> {
  const sampleRate = options.sampleRate ?? VIDEO_AUDIO_SAMPLE_RATE;
  const uniqueSrcs = [...new Set(options.srcs)];
  const map = new Map<string, DecodedAudioClip>();
  if (uniqueSrcs.length === 0) return map;

  await Promise.all(
    uniqueSrcs.map(async (src) => {
      const filePath = resolve(options.staticDir, src.replace(/^\//, ""));
      if (!existsSync(filePath)) {
        throw new Error(`Missing audio asset referenced by trailer timeline: ${filePath}`);
      }
      const proc = Bun.spawn(
        [
          options.ffmpegPath,
          "-v",
          "error",
          "-i",
          filePath,
          "-f",
          "f32le",
          "-ac",
          "1",
          "-ar",
          String(sampleRate),
          "pipe:1",
        ],
        { stdout: "pipe", stderr: "pipe" },
      );
      const [bytes, errText, exitCode] = await Promise.all([
        new Response(proc.stdout).arrayBuffer(),
        new Response(proc.stderr).text(),
        proc.exited,
      ]);
      if (exitCode !== 0) {
        throw new Error(`ffmpeg failed decoding ${src}: ${errText}`);
      }
      const mono = new Float32Array(bytes, 0, Math.floor(bytes.byteLength / 4));
      map.set(src, { sampleRate, mono });
    }),
  );

  return map;
}

/**
 * Deterministic headless browser + ffmpeg video trailer exporter.
 * Drives `window.__trailer.seek(ms)` frame-by-frame, synthesizes sample-accurate stereo audio in
 * parallel with browser startup, and pipes rendered frames straight into `libx264` + `aac`.
 */
export async function exportTrailerVideo(
  options: ExportTrailerVideoOptions,
): Promise<ExportTrailerVideoResult> {
  const totalT0 = performance.now();
  const fps = options.fps ?? 30;
  const viewW = options.width ?? 1280;
  const viewH = options.height ?? 720;
  const dpr = options.scale ?? 1.5;
  const route = options.route ?? "/debug/trailer?capture=1";
  const sampleRate = options.sampleRate ?? VIDEO_AUDIO_SAMPLE_RATE;
  const stepTimeoutMs = options.stepTimeoutMs ?? 30_000;
  const warmupMs = options.warmupMs ?? 350;
  const losslessFrames = options.losslessFrames ?? false;
  const jpegQuality = options.jpegQuality ?? 96;
  const crf = options.crf ?? 22;
  const preset = options.preset ?? "slow";
  const maxrate = options.maxrate ?? "4500k";
  const bufsize = options.bufsize ?? "9000k";

  if (!Number.isFinite(fps) || fps <= 0 || fps > 60) throw new Error(`Invalid fps: ${fps}`);
  if (!Number.isFinite(dpr) || dpr <= 0 || dpr > 3) throw new Error(`Invalid scale: ${dpr}`);

  const chromePath = findChromeBinary();
  const ffmpegPath = Bun.which("ffmpeg");
  if (!options.keyframesOnlyDir && !ffmpegPath) {
    throw new Error("ffmpeg is required on PATH to encode the MP4 trailer.");
  }

  const outPath = resolve(options.repoRoot, options.outPath);
  const posterPath = options.posterPath ? resolve(options.repoRoot, options.posterPath) : undefined;
  const posterTimeMs = options.posterTimeMs ?? Math.max(0, options.durationMs - 1500);
  const staticDir = options.staticDir ?? resolve(options.repoRoot, "apps/ui/static");

  const workDir = await mkdtemp(join(tmpdir(), options.tempPrefix ?? "bge-trailer-"));
  const profileDir = join(workDir, "chrome-profile");
  await mkdir(profileDir, { recursive: true });

  let devServer: Bun.Subprocess | null = null;
  let chrome: Bun.Subprocess | null = null;
  let ffmpeg: Bun.Subprocess<"pipe", "ignore", "pipe"> | null = null;
  let cdp: CdpClient | null = null;

  const cleanup = async () => {
    cdp?.close();
    cdp = null;
    if (ffmpeg) {
      try {
        ffmpeg.kill();
        await ffmpeg.exited;
      } catch {
        // already exited
      }
      ffmpeg = null;
    }
    if (chrome) {
      try {
        chrome.kill();
        await chrome.exited;
      } catch {
        // already exited
      }
      chrome = null;
    }
    if (devServer) {
      try {
        devServer.kill();
        await devServer.exited;
      } catch {
        // already exited
      }
      devServer = null;
    }
    await rm(workDir, { recursive: true, force: true });
  };

  const onSignal = () => {
    void cleanup().finally(() => process.exit(130));
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  try {
    // 1. Kick off parallel soundtrack decode + synthesis while Vite & Chrome boot!
    const wavPath = join(workDir, "soundtrack.wav");
    const audioPromise = options.keyframesOnlyDir
      ? Promise.resolve()
      : (async () => {
          const audioT0 = performance.now();
          const voiceSrcs = options.voiceSrcs ?? [];
          const decoded =
            voiceSrcs.length > 0 && ffmpegPath
              ? await decodeAudioClipsWithFfmpeg({
                  ffmpegPath,
                  staticDir,
                  srcs: voiceSrcs,
                  sampleRate,
                })
              : new Map<string, DecodedAudioClip>();
          const rendered = options.renderAudio(decoded, sampleRate);
          await Bun.write(wavPath, encodeWav16(rendered));
          console.log(
            `  soundtrack.wav ready in ${Math.round(performance.now() - audioT0)} ms` +
              (decoded.size > 0 ? ` (${decoded.size} audio clips spliced)` : ""),
          );
        })();

    // 2. Ensure UI server is listening
    let origin = options.url?.replace(/\/$/, "");
    if (!origin) {
      const port = 19500 + Math.floor(Math.random() * 450);
      origin = `http://127.0.0.1:${port}`;
      const baseCmd = (
        options.devCommand ?? [
          "bun",
          "--filter",
          "@repo/ui",
          "dev",
          "--host",
          "127.0.0.1",
          "--port",
          "{port}",
          "--strictPort",
        ]
      ).map((part) => part.replace("{port}", String(port)));

      const spawnDev = async (cmd: readonly string[]) => {
        const proc = Bun.spawn([...cmd], {
          cwd: options.repoRoot,
          stdout: "pipe",
          stderr: "pipe",
        });
        devServer = proc;
        const result = await waitForHttp(`${origin}${route}`, 25_000, proc);
        if (!result.exited) return null;
        const [outText, errText] = await Promise.all([
          new Response(proc.stdout).text(),
          new Response(proc.stderr).text(),
        ]);
        devServer = null;
        return `${outText}\n${errText}`.trim();
      };

      console.log(`Starting temporary UI server on ${origin}…`);
      let failureLog = await spawnDev(baseCmd);
      if (failureLog && failureLog.includes("--bypass-lock") && !baseCmd.includes("--bypass-lock")) {
        failureLog = await spawnDev([...baseCmd, "--bypass-lock"]);
      }
      if (failureLog) {
        throw new Error(`Temporary UI server exited before becoming ready:\n${failureLog}`);
      }
    } else {
      await waitForHttp(`${origin}${route}`, 5_000);
    }

    // 3. Boot headless Chrome with WebGL
    const glArgs = options.softwareGl
      ? ["--use-gl=angle", "--use-angle=swiftshader"]
      : process.platform === "darwin"
        ? ["--use-gl=angle", "--use-angle=metal"]
        : ["--use-gl=angle", "--use-angle=swiftshader"];

    chrome = Bun.spawn(
      [
        chromePath,
        "--headless=new",
        "--remote-debugging-port=0",
        `--user-data-dir=${profileDir}`,
        ...glArgs,
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--no-first-run",
        "--no-default-browser-check",
        "--hide-scrollbars",
        "--mute-audio",
        "about:blank",
      ],
      { stdout: "ignore", stderr: "pipe" },
    );

    const devtoolsUrl = await (async () => {
      const decoder = new TextDecoder();
      let log = "";
      const timer = setTimeout(() => chrome?.kill(), stepTimeoutMs);
      try {
        for await (const chunk of chrome.stderr as ReadableStream<Uint8Array>) {
          log += decoder.decode(chunk);
          const m = /DevTools listening on (ws:\/\/\S+)/.exec(log);
          if (m) return m[1]!;
        }
      } finally {
        clearTimeout(timer);
      }
      throw new Error(`Chrome exited before exposing DevTools:\n${log}`);
    })();

    cdp = await CdpClient.connect(devtoolsUrl);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const sid = String(sessionId);
    const page = (method: string, params: Record<string, unknown> = {}) =>
      cdp!.send(method, params, sid);

    const pageErrors: string[] = [];
    cdp.onEvent = (method, params) => {
      if (method === "Runtime.exceptionThrown") {
        const details = params["exceptionDetails"] as
          | { exception?: { description?: string }; text?: string }
          | undefined;
        const msg = details?.exception?.description ?? details?.text ?? "Unknown exception";
        console.error("  [page error]", msg);
        pageErrors.push(msg);
      }
      if (method === "Runtime.consoleAPICalled" && params["type"] === "error") {
        const args = (params["args"] as { value?: unknown; description?: string }[] | undefined) ?? [];
        const txt = args.map((a) => String(a.value ?? a.description ?? "")).join(" ");
        console.error("  [console.error]", txt);
      }
    };

    await page("Page.enable");
    await page("Runtime.enable");
    await page("Emulation.setDeviceMetricsOverride", {
      width: viewW,
      height: viewH,
      deviceScaleFactor: dpr,
      mobile: false,
    });

    const evaluate = async (expression: string): Promise<unknown> => {
      const res = await page("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      const exc = res["exceptionDetails"] as
        | { exception?: { description?: string }; text?: string }
        | undefined;
      if (exc) throw new Error(exc.exception?.description ?? exc.text ?? "Evaluation error");
      const val = res["result"] as { value?: unknown } | undefined;
      return val?.value;
    };

    const waitFor = async (expression: string, label: string) => {
      const deadline = Date.now() + stepTimeoutMs;
      while (Date.now() < deadline) {
        if (await evaluate(expression).catch(() => false)) return;
        await Bun.sleep(100);
      }
      throw new Error(`Timed out waiting for ${label}`);
    };

    const targetW = Math.round(viewW * dpr);
    const targetH = Math.round(viewH * dpr);
    console.log(`Loading ${origin}${route} (${targetW}x${targetH})…`);
    await page("Page.navigate", { url: `${origin}${route}` });
    await waitFor(
      `Boolean(window.__trailer) && window.__trailer.isReady()`,
      "trailer stage assets & 3D scene",
    );
    if (warmupMs > 0) await Bun.sleep(warmupMs);

    const captureFrame = async (ms: number, format: "png" | "jpeg"): Promise<Buffer> => {
      await evaluate(`window.__trailer.seek(${ms})`);
      const params: Record<string, unknown> =
        format === "jpeg" ? { format: "jpeg", quality: jpegQuality } : { format: "png" };
      const res = await page("Page.captureScreenshot", params);
      return Buffer.from(String(res["data"]), "base64");
    };

    // 4a. Keyframes-only mode (always lossless PNG)
    if (options.keyframesOnlyDir) {
      const keyDir = resolve(options.keyframesOnlyDir);
      await mkdir(keyDir, { recursive: true });
      const keyframes: readonly VideoKeyframeSpec[] =
        options.keyframes && options.keyframes.length > 0
          ? options.keyframes
          : Array.from({ length: 10 }, (_, idx) => [
              `kf-${String(idx + 1).padStart(2, "0")}`,
              Math.round((idx / 9) * options.durationMs),
            ]);
      for (const [name, ms] of keyframes) {
        const png = await captureFrame(ms, "png");
        const file = join(keyDir, `${name}.png`);
        await Bun.write(file, png);
        console.log(`  keyframe ${name} (${ms} ms) -> ${file}`);
      }
      if (pageErrors.length > 0) {
        throw new Error(`Page errors during keyframe capture:\n${pageErrors.join("\n")}`);
      }
      return {
        mode: "keyframes",
        framesRendered: keyframes.length,
        elapsedMs: Math.round(performance.now() - totalT0),
      };
    }

    // 4b. Full MP4 video render
    await audioPromise;

    await mkdir(dirname(outPath), { recursive: true });
    if (posterPath) {
      await mkdir(dirname(posterPath), { recursive: true });
      await Bun.write(posterPath, await captureFrame(posterTimeMs, "png"));
      console.log(`  poster saved -> ${posterPath}`);
    }

    const totalFrames = Math.round((options.durationMs / 1000) * fps);
    const frameStepMs = 1000 / fps;
    const frameFormat: "png" | "jpeg" = losslessFrames ? "png" : "jpeg";
    const pipeCodec = losslessFrames ? "png" : "mjpeg";
    console.log(
      `Rendering ${totalFrames} frames at ${fps} fps (${targetW}x${targetH}, pipe: ${frameFormat})…`,
    );

    ffmpeg = Bun.spawn(
      [
        ffmpegPath!,
        "-y",
        "-f",
        "image2pipe",
        "-vcodec",
        pipeCodec,
        "-framerate",
        String(fps),
        "-i",
        "pipe:0",
        "-i",
        wavPath,
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "libx264",
        "-preset",
        preset,
        "-crf",
        String(crf),
        "-maxrate",
        maxrate,
        "-bufsize",
        bufsize,
        ...(losslessFrames
          ? ["-pix_fmt", "yuv420p"]
          : [
              "-vf",
              "scale=in_range=full:out_range=tv,format=yuv420p",
              "-color_range",
              "tv",
              "-pix_fmt",
              "yuv420p",
            ]),
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        String(sampleRate),
        "-movflags",
        "+faststart",
        "-shortest",
        outPath,
      ],
      { stdin: "pipe", stdout: "ignore", stderr: "pipe" },
    );

    const ffmpegStderrPromise = new Response(ffmpeg.stderr).text();
    const renderT0 = performance.now();

    for (let i = 0; i < totalFrames; i++) {
      const ms = Math.min(options.durationMs, i * frameStepMs);
      const bytes = await captureFrame(ms, frameFormat);
      ffmpeg.stdin.write(bytes);
      if ((i + 1) % 30 === 0) await ffmpeg.stdin.flush();
      if ((i + 1) % 60 === 0 || i === totalFrames - 1) {
        const elapsedSec = (performance.now() - renderT0) / 1000;
        const rate = (i + 1) / Math.max(0.01, elapsedSec);
        const pct = Math.round(((i + 1) / totalFrames) * 100);
        console.log(
          `  [${String(pct).padStart(3)}%] frame ${i + 1}/${totalFrames} (${(ms / 1000).toFixed(2)}s) · ${rate.toFixed(1)} fps`,
        );
      }
    }
    await ffmpeg.stdin.end();

    const exitCode = await ffmpeg.exited;
    const ffmpegLog = await ffmpegStderrPromise;
    ffmpeg = null;
    if (exitCode !== 0) {
      throw new Error(`ffmpeg exited with code ${exitCode}:\n${ffmpegLog}`);
    }
    if (pageErrors.length > 0) {
      throw new Error(`Uncaught browser errors during export:\n${pageErrors.join("\n")}`);
    }

    const stat = await Bun.file(outPath).stat();
    const elapsedMs = Math.round(performance.now() - totalT0);
    console.log(
      `\nExported launch trailer -> ${outPath} (${(stat.size / (1024 * 1024)).toFixed(2)} MB in ${(elapsedMs / 1000).toFixed(1)}s)`,
    );
    return {
      mode: "video",
      outPath,
      posterPath,
      bytes: stat.size,
      framesRendered: totalFrames,
      elapsedMs,
    };
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
    await cleanup();
  }
}

/**
 * Standard CLI entry point for a game repository's `scripts/export-trailer.ts`.
 * Parses flags (`--out`, `--poster`, `--fps`, `--scale`, `--url`, `--keyframes-only`, `--lossless`,
 * `--software`, `--crf`, `--preset`, `--maxrate`, `-h`) and runs `exportTrailerVideo`.
 */
export async function runTrailerExportCli(
  config: TrailerExportCliConfig,
  argv: readonly string[] = process.argv.slice(2),
): Promise<ExportTrailerVideoResult | void> {
  const defaultOut = config.defaultOut ?? "docs/media/trailer.mp4";
  const defaultPoster = config.defaultPoster ?? "docs/media/trailer-poster.png";
  const defaultFps = config.defaultFps ?? 30;
  const defaultCrf = config.defaultCrf ?? 22;
  const defaultMaxrate = config.defaultMaxrate ?? "4500k";
  const defaultBufsize = config.defaultBufsize ?? "9000k";

  const { values } = parseArgs({
    args: [...argv],
    options: {
      out: { type: "string", default: defaultOut },
      poster: { type: "string", default: defaultPoster },
      fps: { type: "string", default: String(defaultFps) },
      scale: { type: "string", default: "1.5" },
      url: { type: "string" },
      "keyframes-only": { type: "string" },
      lossless: { type: "boolean", default: false },
      software: { type: "boolean", default: false },
      crf: { type: "string", default: String(defaultCrf) },
      preset: { type: "string", default: "slow" },
      maxrate: { type: "string", default: defaultMaxrate },
      bufsize: { type: "string", default: defaultBufsize },
      help: { type: "boolean", short: "h" },
    },
  });

  if (values.help) {
    console.log(`${config.title}

  ./scripts/export-trailer.ts [--out ${defaultOut}] [--poster ${defaultPoster}]
                              [--fps ${defaultFps}] [--scale 1.5] [--url http://127.0.0.1:PORT]
                              [--keyframes-only <dir>] [--lossless] [--software]
                              [--crf ${defaultCrf}] [--preset slow] [--maxrate ${defaultMaxrate}]

  --out             Output MP4 path (default: ${defaultOut})
  --poster          Hero poster PNG path (default: ${defaultPoster})
  --fps             Frame rate (default: ${defaultFps})
  --scale           Device pixel ratio on 1280x720 frame (1.5 -> 1920x1080 Full HD)
  --url             Existing running UI origin (starts temporary Vite server if omitted)
  --keyframes-only  Capture director keyframe PNGs into <dir> instead of encoding full video
  --lossless        Pipe lossless PNG frames instead of fast q=96 JPEG frames
  --software        Use SwiftShader software WebGL instead of hardware ANGLE
  --crf             x264 CRF quality factor (default: ${defaultCrf})
  --preset          x264 speed preset (default: slow)
  --maxrate         VBV max bitrate (default: ${defaultMaxrate})`);
    return;
  }

  return exportTrailerVideo({
    repoRoot: config.repoRoot,
    durationMs: config.durationMs,
    fps: Number(values.fps),
    scale: Number(values.scale),
    route: config.route,
    url: values.url,
    devCommand: config.devCommand,
    outPath: values.out,
    posterPath: values.poster,
    posterTimeMs: config.posterTimeMs,
    keyframesOnlyDir: values["keyframes-only"],
    keyframes: config.keyframes,
    staticDir: config.staticDir,
    voiceSrcs: config.voiceSrcs,
    renderAudio: config.renderAudio,
    losslessFrames: values.lossless,
    softwareGl: values.software,
    crf: Number(values.crf),
    preset: values.preset,
    maxrate: values.maxrate,
    bufsize: values.bufsize,
    tempPrefix: config.tempPrefix,
  });
}
