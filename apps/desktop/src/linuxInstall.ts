import { existsSync, lstatSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";

export type LinuxAppImage = { kind: "AppImage"; path: string; ino: number; dev: number };
export type LinuxInstall = LinuxAppImage | { kind: "deb" | "directory" };

/**
 * The launcher, updater and recovery window need the same installation type. An app
 * started in a terminal inside another AppImage can inherit that app's APPIMAGE.
 */
export function linuxInstall(resources = process.resourcesPath, env = process.env): LinuxInstall {
  const directory = { kind: "directory" } as const;
  if (!resources) return directory;
  try {
    const marker = join(resources, "package-type");
    if (existsSync(marker))
      return readFileSync(marker, "utf8").trim() === "deb" ? { kind: "deb" } : directory;
    const { APPIMAGE: path, APPDIR: mount } = env;
    if (
      !path ||
      !isAbsolute(path) ||
      !mount ||
      !isAbsolute(mount) ||
      join(mount, "resources") !== resources
    )
      return directory;
    const file = lstatSync(path);
    if (file.isFile()) return { kind: "AppImage", path, ino: file.ino, dev: file.dev };
  } catch {
    // An unreadable marker or missing image cannot reliably identify an installation.
  }
  return directory;
}
