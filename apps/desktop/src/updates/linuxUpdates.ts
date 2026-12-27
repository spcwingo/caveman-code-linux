import {
  chmodSync,
  constants,
  copyFileSync,
  lstatSync,
  mkdtempSync,
  renameSync,
  rmSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import { AppImageUpdater } from "electron-updater";
import type { LinuxAppImage } from "../linuxInstall.ts";

/**
 * Keep the path that menu entries and the CLI use, even for a versioned filename. The default
 * installer unlinks the old image first and can change its name. Stage beside it so the rename
 * is atomic even when the updater cache is on another filesystem.
 */
function replaceAppImage(image: LinuxAppImage, download: string): void {
  const dir = mkdtempSync(join(dirname(image.path), ".caveman-update-"));
  try {
    const staged = join(dir, "update.AppImage");
    copyFileSync(download, staged, constants.COPYFILE_FICLONE);
    const current = lstatSync(image.path);
    if (current.dev !== image.dev || current.ino !== image.ino || !current.isFile())
      throw new Error("The AppImage changed since launch. Restart Caveman Code to check again.");
    chmodSync(staged, current.mode & 0o777);
    renameSync(staged, image.path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Use electron-updater's download, verification and quit handling, with a stable install path. */
export function appImageUpdater(image: LinuxAppImage): AppImageUpdater {
  class CavemanAppImageUpdater extends AppImageUpdater {
    protected override doInstall(options: { isForceRunAfter: boolean }): boolean {
      const download = this.installerPath;
      if (!download) throw new Error("The AppImage update is missing.");
      replaceAppImage(image, download);
      if (options.isForceRunAfter) app.relaunch({ execPath: image.path, args: [] });
      return true;
    }
  }
  return new CavemanAppImageUpdater();
}
