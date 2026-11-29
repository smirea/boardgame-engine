import type { GameRecording } from "./record.ts";
import type { StackFrame, StackTransition } from "./stack.ts";

export type CheckpointEntry<Save> = {
  name: string;
  savedAt: number;
  save: Save;
};

export type DebugStorage<Save> = {
  getSnapshot: () => Save | null;
  setSnapshot: (save: Save | null) => void;
  getCheckpoints: () => CheckpointEntry<Save>[];
  setCheckpoints: (entries: CheckpointEntry<Save>[]) => void;
};

export function createMemoryDebugStorage<Save>(): DebugStorage<Save> {
  let snapshot: Save | null = null;
  let checkpoints: CheckpointEntry<Save>[] = [];
  return {
    getSnapshot: () => snapshot,
    setSnapshot: (next) => {
      snapshot = next;
    },
    getCheckpoints: () => checkpoints,
    setCheckpoints: (entries) => {
      checkpoints = entries;
    },
  };
}

export type DebugControllerConfig<
  State,
  Save,
  Cmd,
  Extra extends Record<string, unknown> = Record<string, never>,
> = {
  getState: () => State | null;
  getSave: () => Save | null;
  loadSave: (raw: unknown) => void;
  explain: (cmd: Cmd) => string | null;
  send: (cmd: Cmd) => void;
  getRecord?: (() => GameRecording<State, Cmd> | null) | undefined;
  exportRecord?: (() => Promise<string | null>) | undefined;
  storage?: DebugStorage<Save> | undefined;
  maxCheckpoints?: number | undefined;
  maxTrace?: number | undefined;
  extra?: Extra | undefined;
};

export type DebugController<
  State,
  Save,
  Cmd,
  Frame extends StackFrame = StackFrame,
  Ev = unknown,
  Cue = unknown,
  Extra extends Record<string, unknown> = Record<string, never>,
> = {
  getState: () => State | null;
  getSave: () => Save | null;
  exportSave: () => string;
  saveState: () => Save | null;
  loadState: (raw?: unknown) => void;
  setState: (raw: unknown) => void;
  checkpoint: (name: string) => string[];
  restore: (name: string) => void;
  deleteCheckpoint: (name: string) => string[];
  checkpoints: () => string[];
  send: (cmd: Cmd) => string | null;
  getRecord: () => GameRecording<State, Cmd> | null;
  fetchRecord: () => Promise<string | null>;
  pushTransition: (transition: StackTransition<State, Frame, Cmd, Ev, Cue>) => void;
  transitions: () => readonly StackTransition<State, Frame, Cmd, Ev, Cue>[];
  lastTransition: () => StackTransition<State, Frame, Cmd, Ev, Cue> | null;
  clearTransitions: () => void;
} & Extra;

export function createDebugController<
  State,
  Save,
  Cmd,
  Frame extends StackFrame = StackFrame,
  Ev = unknown,
  Cue = unknown,
  Extra extends Record<string, unknown> = Record<string, never>,
>(
  config: DebugControllerConfig<State, Save, Cmd, Extra>,
): DebugController<State, Save, Cmd, Frame, Ev, Cue, Extra> {
  const storage = config.storage ?? createMemoryDebugStorage<Save>();
  const maxCheckpoints = config.maxCheckpoints ?? 12;
  const maxTrace = config.maxTrace ?? 64;
  const history: StackTransition<State, Frame, Cmd, Ev, Cue>[] = [];

  const api = {
    getState: () => config.getState(),
    getSave: () => config.getSave(),
    exportSave: () => JSON.stringify(config.getSave()),
    saveState: () => {
      const save = config.getSave();
      storage.setSnapshot(save);
      return save;
    },
    loadState: (raw?: unknown) => {
      const target = raw === undefined ? storage.getSnapshot() : raw;
      if (target === null || target === undefined) {
        throw new Error("No saved debug snapshot to load");
      }
      config.loadSave(target);
    },
    setState: (raw: unknown) => config.loadSave(raw),
    checkpoint: (name: string) => {
      const save = config.getSave();
      if (save === null) throw new Error("Cannot checkpoint while no state is loaded");
      const kept = [
        ...storage.getCheckpoints().filter((entry) => entry.name !== name),
        { name, savedAt: Date.now(), save },
      ].slice(-maxCheckpoints);
      storage.setCheckpoints(kept);
      return kept.map((entry) => entry.name);
    },
    restore: (name: string) => {
      const found = storage.getCheckpoints().find((entry) => entry.name === name);
      if (!found) throw new Error(`No checkpoint named "${name}"`);
      config.loadSave(found.save);
    },
    deleteCheckpoint: (name: string) => {
      const kept = storage.getCheckpoints().filter((entry) => entry.name !== name);
      storage.setCheckpoints(kept);
      return kept.map((entry) => entry.name);
    },
    checkpoints: () => storage.getCheckpoints().map((entry) => entry.name),
    send: (cmd: Cmd) => {
      const reason = config.explain(cmd);
      if (reason === null) config.send(cmd);
      return reason;
    },
    getRecord: () => config.getRecord?.() ?? null,
    fetchRecord: () => {
      if (config.exportRecord) return config.exportRecord();
      const rec = config.getRecord?.() ?? null;
      return Promise.resolve(rec ? JSON.stringify(rec) : null);
    },
    pushTransition: (transition: StackTransition<State, Frame, Cmd, Ev, Cue>) => {
      history.push(transition);
      if (history.length > maxTrace) history.splice(0, history.length - maxTrace);
    },
    transitions: () => history,
    lastTransition: () => history[history.length - 1] ?? null,
    clearTransitions: () => {
      history.length = 0;
    },
    ...(config.extra ?? ({} as Extra)),
  };

  return api as DebugController<State, Save, Cmd, Frame, Ev, Cue, Extra>;
}
