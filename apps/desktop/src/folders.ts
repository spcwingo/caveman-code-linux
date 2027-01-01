// Reveal in Linux Terminal for a
// project's folder or a chat's worktree (the sidebar's menus). The page names
// a path; main only ever reveals it (showItemInFolder, which selects and never
// opens or runs anything) or opens a terminal at a directory, and only for an
// absolute, existing path. Electron-free, so it tests without Electron.
import { existsSync, lstatSync, statSync } from "node:fs";
import { isAbsolute, join, normalize, win32 } from "node:path";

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
  if (platform === "darwin") return { command: "open", args: ["-a", "Terminal", dir] };
  if (platform === "linux") {
    const command = linuxTerminal(env, exists);
    return command === undefined ? null : { command, args: [], cwd: dir };
  }
  if (platform !== "win32") return null;
  const wt = env.LOCALAPPDATA && WINDOWS_ABSOLUTE.test(env.LOCALAPPDATA) ? win32.join(env.LOCALAPPDATA, "Microsoft", "WindowsApps", "wt.exe") : undefined;
  if (wt && exists(wt)) return { command: wt, args: ["-d", "."], cwd: dir };
  const cmd = commandPrompt(env);
  // `start`'s first quoted argument is the window's title. /s: cmd.exe drops the outer quotes and keeps the rest.
  return { command: cmd, args: ["/d", "/s", "/c", `"start "" "${cmd}""`], cwd: dir, verbatim: true };
}

/** A drive or UNC path: never resolved against the folder a program starts in. */
const WINDOWS_ABSOLUTE = /^(?:[A-Za-z]:\\|\\\\)/;

/** Linux terminal launchers accepted from the environment, in preference order. */
const LINUX_TERMINALS = ["xdg-terminal-exec", "x-terminal-emulator", "konsole", "gnome-terminal", "kitty", "alacritty", "wezterm"];

/** A bare executable name: no arguments, separators, or relative paths can enter a spawn command. */
const LINUX_COMMAND = /^[A-Za-z0-9][A-Za-z0-9+._-]*$/;

function linuxTerminal(env: NodeJS.ProcessEnv, exists: (path: string) => boolean): string | undefined {
  const path = (env.PATH ?? "").split(":").filter((part) => isAbsolute(part));
  const resolve = (value: string | undefined): string | undefined => {
    if (value === undefined) return undefined;
    if (isAbsolute(value)) return exists(value) ? value : undefined;
    if (!LINUX_COMMAND.test(value)) return undefined;
    for (const directory of path) {
      const candidate = join(directory, value);
      if (exists(candidate)) return candidate;
    }
    return undefined;
  };

  return resolve(env.TERMINAL) ?? LINUX_TERMINALS.map(resolve).find((command) => command !== undefined);
}

/** cmd.exe by absolute path: ComSpec when it is one (and holds no quote), else System32's. */
function commandPrompt(env: NodeJS.ProcessEnv): string {
  const comspec = env.ComSpec;
  if (comspec && WINDOWS_ABSOLUTE.test(comspec) && !comspec.includes('"')) return comspec;
  return win32.join(env.SystemRoot || env.windir || "C:\\Windows", "System32", "cmd.exe");
}

/** The Linux path is a reparse point that stat may not follow; lstat sees it. */
const isFile = (path: string): boolean => existsSync(path) || lstatSync(path, { throwIfNoEntry: false }) !== undefined;
