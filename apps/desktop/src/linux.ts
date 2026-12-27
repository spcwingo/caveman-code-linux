import { accessSync, constants, statSync } from "node:fs";
import { posix } from "node:path";

function executable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** Resolve desktop utilities before changing to a project directory. Never search relative PATH entries. */
export function linuxExecutable(
  names: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = executable,
): string | undefined {
  const dirs = (env.PATH ?? "/usr/local/bin:/usr/bin:/bin").split(":").filter(posix.isAbsolute);
  for (const name of names) {
    if (posix.isAbsolute(name)) {
      if (exists(name)) return name;
    } else if (/^[\w.+-]+$/.test(name)) {
      for (const dir of dirs) {
        const path = posix.join(dir, name);
        if (exists(path)) return path;
      }
    }
  }
  return undefined;
}
