export type SaveEnvelope<State, V extends number = number> = {
  version: V;
  savedAt?: number;
  state: State;
};

export class SaveError extends Error {
  readonly path: string;

  constructor(path: string, message: string) {
    super(`Invalid save at ${path}: ${message}`);
    this.name = "SaveError";
    this.path = path;
  }
}

export function failSave(path: string, message: string): never {
  throw new SaveError(path, message);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function exactKeys(
  value: unknown,
  path: string,
  required: readonly string[],
  optional: readonly string[] = [],
): Record<string, unknown> {
  if (!isRecord(value)) failSave(path, "expected an object");
  for (const key of required) {
    if (!(key in value)) failSave(`${path}.${key}`, "missing");
  }
  const allowed = new Set([...required, ...optional]);
  const extras = Object.keys(value).filter((key) => !allowed.has(key));
  if (extras.length > 0) failSave(path, `unexpected keys ${extras.join(", ")}`);
  return value;
}

export function assertInt(
  value: unknown,
  path: string,
  min = Number.MIN_SAFE_INTEGER,
  max = Number.MAX_SAFE_INTEGER,
): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    failSave(path, `expected an integer from ${min} to ${max}`);
  }
  return value;
}

export function assertNumber(
  value: unknown,
  path: string,
  min = -Infinity,
  max = Infinity,
): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    failSave(path, `expected a finite number from ${min} to ${max}`);
  }
  return value;
}

export function assertString(
  value: unknown,
  path: string,
  options?: { minLength?: number; maxLength?: number },
): string {
  if (typeof value !== "string") failSave(path, "expected a string");
  if (options?.minLength !== undefined && value.length < options.minLength) {
    failSave(path, `expected string of length >= ${options.minLength}`);
  }
  if (options?.maxLength !== undefined && value.length > options.maxLength) {
    failSave(path, `expected string of length <= ${options.maxLength}`);
  }
  return value;
}

export function assertBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") failSave(path, "expected a boolean");
  return value;
}

export function assertArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) failSave(path, "expected an array");
  return value;
}

export function assertOneOf<T extends string | number>(
  value: unknown,
  path: string,
  allowed: readonly T[],
): T {
  if (!allowed.includes(value as T)) {
    failSave(path, `expected one of ${allowed.join(", ")}`);
  }
  return value as T;
}

export type SaveCodecConfig<State, V extends number> = {
  version: V;
  validate: (rawState: unknown) => State;
  migrate?: ((raw: unknown, version: unknown) => SaveEnvelope<State, V> | null) | undefined;
  invariants?: ((state: State) => readonly string[]) | undefined;
};

export type SaveCodec<State, V extends number> = {
  readonly version: V;
  toSave: (state: State, savedAt?: number) => SaveEnvelope<State, V>;
  parseSave: (raw: unknown) => SaveEnvelope<State, V>;
  serialize: (state: State, savedAt?: number) => string;
  deserialize: (json: string) => SaveEnvelope<State, V>;
};

export function createSaveCodec<State, V extends number>(
  config: SaveCodecConfig<State, V>,
): SaveCodec<State, V> {
  const toSave = (state: State, savedAt?: number): SaveEnvelope<State, V> => {
    const cloned = JSON.parse(JSON.stringify(state)) as State;
    return savedAt === undefined
      ? { version: config.version, state: cloned }
      : { version: config.version, savedAt, state: cloned };
  };

  const parseSave = (raw: unknown): SaveEnvelope<State, V> => {
    const input = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
    if (!isRecord(input)) failSave("save", "expected an object");

    let candidate: Record<string, unknown> = input;
    if (candidate["version"] !== config.version) {
      const migrated = config.migrate?.(candidate, candidate["version"]);
      if (!migrated) {
        failSave("save.version", `expected ${config.version}, got ${String(candidate["version"])}`);
      }
      candidate = migrated as unknown as Record<string, unknown>;
    }

    exactKeys(candidate, "save", ["version", "state"], ["savedAt"]);
    if (candidate["version"] !== config.version) {
      failSave("save.version", `expected ${config.version}`);
    }
    const savedAt =
      candidate["savedAt"] === undefined
        ? undefined
        : assertNumber(candidate["savedAt"], "save.savedAt", 0);

    const validated = config.validate(candidate["state"]);
    if (config.invariants) {
      const problems = config.invariants(validated);
      if (problems.length > 0) failSave("state", problems.join("; "));
    }

    const cloned = JSON.parse(JSON.stringify(validated)) as State;
    return savedAt === undefined
      ? { version: config.version, state: cloned }
      : { version: config.version, savedAt, state: cloned };
  };

  return {
    version: config.version,
    toSave,
    parseSave,
    serialize: (state, savedAt) => JSON.stringify(toSave(state, savedAt)),
    deserialize: (json) => parseSave(JSON.parse(json)),
  };
}
