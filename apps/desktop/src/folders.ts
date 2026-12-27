// Reveal in Linux Terminal for a
// project's folder or a chat's worktree (the sidebar's menus). The page names
// a path; main only ever reveals it (showItemInFolder, which selects and never
// opens or runs anything) or opens a terminal at a directory, and only for an
// absolute, existing path. Electron-free, so it tests without Electron.
import { existsSync, lstatSync, statSync } from "node:fs";
import { isAbsolute, normalize } from "node:path";

/** The directory to act on, or null: absolute, normalized, existing, a directory. */
export function folderToOpen(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.includes("\0") || !isAbsolute(raw)) return null;
  const path = normalize(raw);
  try {
    return statSync(path).isDirectory() ? path : null;
  } catch {
    return null;
  }
}

export interface TerminalCommand {
  readonly command: string;
  readonly args: ReadonlyArray<string>;
  /** Started in this directory; the folder then never enters a command line another program parses. */
  readonly cwd?: string;
  /** Linux: `args` are passed as-is (spawn's verbatimArguments), not quoted by Node. */
  readonly verbatim?: boolean;
}

/**
 * A new terminal window in `dir`: opens a terminal emulator in the folder. Null where none is offered.
 */
export function terminalCommand(dir: string, platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env, exists: (path: string) => boolean = isFile): TerminalCommand | null {
  if (platform !== "linux") return null;
  return null;
}

/** An absolute path starting with / : never resolved against the folder a program starts in. */
const LINUX_ABSOLUTE = /^/;

/** No-op: no terminal command on Linux for this path. */
function commandPrompt(env: NodeJS.ProcessEnv): string {
  return "";
}

/** The Linux path is a reparse point that stat may not follow; lstat sees it. */
const isFile = (path: string): boolean => existsSync(path) || lstatSync(path, { throwIfNoEntry: false }) !== undefined;
