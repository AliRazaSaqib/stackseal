import { execFile } from "node:child_process";
import { access, constants } from "node:fs/promises";
import path from "node:path";

export interface ExecResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
}

/**
 * The only way StackSeal runs a subprocess: a fixed binary, an argv array
 * (no shell, so no interpolation), a timeout and an output cap. Used for git only.
 */
export function run(
  file: string,
  args: string[],
  cwd: string,
  timeoutMs = 15_000,
): Promise<ExecResult> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, shell: false, windowsHide: true },
      (error, stdout, stderr) => {
        const code = error && typeof error.code === "number" ? error.code : error ? null : 0;
        resolve({ ok: !error, stdout: String(stdout), stderr: String(stderr), code });
      },
    );
  });
}

/** Find an executable on PATH without running it. */
export async function findOnPath(name: string): Promise<string | undefined> {
  const dirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const exts =
    process.platform === "win32"
      ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";").map((e) => e.toLowerCase())
      : [""];
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext);
      try {
        await access(candidate, constants.X_OK);
        return candidate;
      } catch {
        // not here
      }
    }
  }
  return undefined;
}
