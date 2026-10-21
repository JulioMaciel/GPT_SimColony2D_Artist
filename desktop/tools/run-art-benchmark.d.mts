export interface RunChildProcessOptions {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  windowsHide?: boolean;
  signal?: AbortSignal;
  outputStdout?: (chunk: Buffer) => void;
  outputStderr?: (chunk: Buffer) => void;
}

export interface RunChildProcessResult {
  exitCode: number;
  signal: NodeJS.Signals | null;
  stderr: string;
}

export function runChildProcess(
  command: string,
  args: string[],
  options?: RunChildProcessOptions,
): Promise<RunChildProcessResult>;
