import type { MasterError } from "../errors.ts";

export type OutputMode = "json" | "plain" | "quiet";

export interface Envelope {
  command: string;
  ok: boolean;
  data?: unknown;
  error?: { code: number; message: string };
}

export class Emitter {
  private dataValue: unknown;
  private errorValue: MasterError | undefined;

  constructor(
    private readonly command: string,
    private readonly mode: OutputMode,
    private readonly stdout: (s: string) => void = writeStdout,
    private readonly stderr: (s: string) => void = writeStderr,
  ) {}

  out(msg: string): void {
    if (this.mode === "plain") this.stdout(msg);
  }

  progress(msg: string): void {
    if (this.mode !== "quiet") this.stderr(msg);
  }

  warn(msg: string): void {
    if (this.mode !== "quiet") this.stderr(`warning: ${msg}`);
  }

  json(data: unknown): void {
    this.dataValue = data;
  }

  fail(err: MasterError): void {
    this.errorValue = err;
  }

  get error(): MasterError | undefined {
    return this.errorValue;
  }

  envelope(): Envelope {
    if (this.errorValue) {
      return {
        command: this.command,
        ok: false,
        error: { code: this.errorValue.code, message: this.errorValue.message },
      };
    }
    return { command: this.command, ok: true, data: this.dataValue };
  }

  finish(): void {
    if (this.mode === "json") {
      this.stdout(JSON.stringify(this.envelope()));
      if (this.errorValue) this.stderr(this.errorValue.message);
    } else if (this.errorValue) {
      this.stderr(this.errorValue.message);
    }
  }
}

function writeStdout(s: string): void {
  Deno.stdout.writeSync(new TextEncoder().encode(s + "\n"));
}

function writeStderr(s: string): void {
  Deno.stderr.writeSync(new TextEncoder().encode(s + "\n"));
}
