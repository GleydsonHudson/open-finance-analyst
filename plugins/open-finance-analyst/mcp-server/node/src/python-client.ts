import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";


const DEFAULT_TIMEOUT_MS = 2_000;
const MAX_MESSAGE_BYTES = 65_536;
const SAFE_ERROR_CODE = /^[A-Z][A-Z0-9_]{0,63}$/;

export type PythonAnalyticsError = {
  code: string;
  message: string;
};

export type PythonAnalyticsResponse<T = unknown> =
  | { id: string; ok: true; result: T }
  | { id: string; ok: false; error: PythonAnalyticsError };

export type PythonAnalyticsClientOptions = {
  command?: string;
  args?: string[];
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  onDiagnostic?: (message: string) => void;
};

type PendingCall = {
  generation: number;
  resolve: (response: PythonAnalyticsResponse) => void;
  timer: NodeJS.Timeout;
};

type WorkerHandle = {
  buffer: Buffer;
  child: ChildProcessWithoutNullStreams;
  generation: number;
};

function errorResponse(id: string, code: string, message: string): PythonAnalyticsResponse {
  return { id, ok: false, error: { code, message } };
}

function finiteJsonValue(value: unknown, active = new Set<object>()): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object") return false;
  if (active.has(value)) return false;

  active.add(value);
  try {
    if (Array.isArray(value)) return value.every((item) => finiteJsonValue(item, active));
    return Object.entries(value).every(([key, item]) => key.length > 0 && finiteJsonValue(item, active));
  } finally {
    active.delete(value);
  }
}

function safeWorkerError(code: string): PythonAnalyticsError | undefined {
  if (!SAFE_ERROR_CODE.test(code)) return undefined;
  const messages: Record<string, string> = {
    DEADLINE_EXCEEDED: "Python analytics deadline exceeded",
    INTERNAL_ERROR: "Python analytics worker failed",
    INVALID_REQUEST: "Python analytics request is invalid",
    MESSAGE_TOO_LARGE: "Python analytics message is too large",
    METHOD_NOT_FOUND: "Python analytics method is not available",
  };
  const message = messages[code];
  return message ? { code, message } : undefined;
}

function validateResponse(value: unknown): PythonAnalyticsResponse | undefined {
  if (value === null || typeof value !== "object") return undefined;
  const response = value as Record<string, unknown>;
  if (typeof response.id !== "string" || response.id.length === 0 || typeof response.ok !== "boolean") {
    return undefined;
  }
  if (response.ok) {
    return finiteJsonValue(response.result)
      ? { id: response.id, ok: true, result: response.result }
      : undefined;
  }
  if (response.error === null || typeof response.error !== "object") return undefined;
  const code = (response.error as Record<string, unknown>).code;
  if (typeof code !== "string") return undefined;
  const safeError = safeWorkerError(code);
  return safeError ? { id: response.id, ok: false, error: safeError } : undefined;
}

export class PythonAnalyticsClient {
  readonly #command: string;
  readonly #args: string[];
  readonly #cwd: string;
  readonly #env: NodeJS.ProcessEnv;
  readonly #timeoutMs: number;
  readonly #onDiagnostic?: (message: string) => void;
  readonly #pending = new Map<string, PendingCall>();
  #current?: WorkerHandle;
  #starting?: Promise<WorkerHandle>;
  #startingGeneration?: number;
  #nextId = 0;
  #nextGeneration = 0;
  #closed = false;

  constructor(options: PythonAnalyticsClientOptions = {}) {
    const pythonRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../python");
    const defaultCommand = resolve(
      pythonRoot,
      ".venv",
      process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
    );
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("timeoutMs must be positive and finite");

    this.#command = options.command ?? defaultCommand;
    this.#args = options.args ?? ["-m", "open_finance_analytics"];
    this.#cwd = options.cwd ?? pythonRoot;
    this.#env = options.env ?? process.env;
    this.#timeoutMs = timeoutMs;
    this.#onDiagnostic = options.onDiagnostic;
  }

  async call(method: string, params: Record<string, unknown>): Promise<PythonAnalyticsResponse> {
    const id = `python-${++this.#nextId}`;
    if (
      this.#closed ||
      typeof method !== "string" ||
      method.length === 0 ||
      params === null ||
      typeof params !== "object" ||
      !finiteJsonValue(params)
    ) {
      return this.#closed
        ? errorResponse(id, "PYTHON_UNAVAILABLE", "Python analytics worker is unavailable")
        : errorResponse(id, "INVALID_REQUEST", "Python analytics request is invalid");
    }

    const deadlineMs = Date.now() + this.#timeoutMs;
    let line: string;
    try {
      line = JSON.stringify({ id, method, params, deadlineMs });
    } catch {
      return errorResponse(id, "INVALID_REQUEST", "Python analytics request is invalid");
    }
    if (Buffer.byteLength(line, "utf8") > MAX_MESSAGE_BYTES) {
      return errorResponse(id, "INVALID_REQUEST", "Python analytics request is invalid");
    }

    let worker: WorkerHandle;
    try {
      worker = await this.#start();
    } catch {
      return errorResponse(id, "PYTHON_UNAVAILABLE", "Python analytics worker is unavailable");
    }
    if (this.#current !== worker) {
      return errorResponse(id, "PYTHON_UNAVAILABLE", "Python analytics worker is unavailable");
    }

    return new Promise<PythonAnalyticsResponse>((resolveCall) => {
      const timer = setTimeout(() => {
        const pending = this.#pending.get(id);
        if (!pending || pending.generation !== worker.generation) return;
        this.#pending.delete(id);
        resolveCall(errorResponse(id, "PYTHON_TIMEOUT", "Python analytics worker timed out"));
        this.#terminate("PYTHON_UNAVAILABLE", "Python analytics worker is unavailable", worker);
      }, this.#timeoutMs);
      this.#pending.set(id, { generation: worker.generation, resolve: resolveCall, timer });
      worker.child.stdin.write(`${line}\n`, (error) => {
        if (!error) return;
        const pending = this.#pending.get(id);
        if (!pending || pending.generation !== worker.generation) return;
        clearTimeout(pending.timer);
        this.#pending.delete(id);
        pending.resolve(errorResponse(id, "PYTHON_UNAVAILABLE", "Python analytics worker is unavailable"));
        this.#terminate("PYTHON_UNAVAILABLE", "Python analytics worker is unavailable", worker);
      });
    });
  }

  async close(): Promise<void> {
    this.#closed = true;
    this.#terminate("PYTHON_UNAVAILABLE", "Python analytics worker is unavailable");
  }

  #start(): Promise<WorkerHandle> {
    if (this.#current) return Promise.resolve(this.#current);
    if (this.#starting) return this.#starting;

    const generation = ++this.#nextGeneration;
    const starting = new Promise<WorkerHandle>((resolveStart, rejectStart) => {
      const child = spawn(this.#command, this.#args, {
        cwd: this.#cwd,
        env: this.#env,
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      });
      const worker = { buffer: Buffer.alloc(0), child, generation };
      this.#current = worker;
      child.stdin.on("error", () => {
        this.#terminate("PYTHON_UNAVAILABLE", "Python analytics worker is unavailable", worker);
      });
      child.stdout.on("data", (chunk: Buffer) => this.#receive(worker, chunk));
      child.stderr.on("data", (chunk: Buffer) => {
        if (this.#current === worker) {
          this.#onDiagnostic?.(chunk.toString("utf8", 0, 4_096));
        }
      });
      child.once("spawn", () => resolveStart(worker));
      child.once("error", () => {
        rejectStart(new Error("Python worker unavailable"));
        this.#terminate("PYTHON_UNAVAILABLE", "Python analytics worker is unavailable", worker);
      });
      child.once("exit", () => {
        if (this.#current !== worker) return;
        this.#current = undefined;
        this.#resolvePending("PYTHON_UNAVAILABLE", "Python analytics worker is unavailable", generation);
      });
    }).finally(() => {
      if (this.#startingGeneration === generation) {
        this.#starting = undefined;
        this.#startingGeneration = undefined;
      }
    });
    this.#starting = starting;
    this.#startingGeneration = generation;
    return starting;
  }

  #receive(worker: WorkerHandle, chunk: Buffer): void {
    if (this.#current !== worker) return;
    let offset = 0;
    while (offset < chunk.length) {
      const newline = chunk.indexOf(0x0a, offset);
      const end = newline === -1 ? chunk.length : newline;
      const segment = chunk.subarray(offset, end);
      if (worker.buffer.length + segment.length > MAX_MESSAGE_BYTES) {
        this.#protocolFailure(worker);
        return;
      }
      worker.buffer = Buffer.concat([worker.buffer, segment]);
      if (newline === -1) return;

      const payload = worker.buffer;
      worker.buffer = Buffer.alloc(0);
      offset = newline + 1;
      let parsed: unknown;
      try {
        parsed = JSON.parse(payload.toString("utf8"));
      } catch {
        this.#protocolFailure(worker);
        return;
      }
      const response = validateResponse(parsed);
      if (!response) {
        this.#protocolFailure(worker);
        return;
      }
      const pending = this.#pending.get(response.id);
      if (!pending || pending.generation !== worker.generation) {
        this.#protocolFailure(worker);
        return;
      }
      clearTimeout(pending.timer);
      this.#pending.delete(response.id);
      pending.resolve(response);
    }
  }

  #protocolFailure(worker: WorkerHandle): void {
    this.#terminate(
      "PYTHON_PROTOCOL_ERROR",
      "Python analytics worker returned an invalid response",
      worker,
    );
  }

  #terminate(code: string, message: string, worker = this.#current): void {
    if (!worker) {
      this.#resolvePending(code, message);
      return;
    }
    if (this.#current !== worker) return;
    this.#current = undefined;
    this.#resolvePending(code, message, worker.generation);
    if (worker.child.exitCode === null && worker.child.signalCode === null) worker.child.kill();
  }

  #resolvePending(code: string, message: string, generation?: number): void {
    for (const [id, pending] of this.#pending) {
      if (generation !== undefined && pending.generation !== generation) continue;
      clearTimeout(pending.timer);
      pending.resolve(errorResponse(id, code, message));
      this.#pending.delete(id);
    }
  }
}
