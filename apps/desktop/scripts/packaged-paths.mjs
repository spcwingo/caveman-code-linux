// The paths electron-builder writes for a native build. The Linux executable
// has a distinct name so the terminal command can stay caveman-code.
import { join } from "node:path";

export const linuxExecutable = "caveman-code-desktop";

export function packagedPaths(platform = process.platform, arch = process.arch) {
  const suffix = arch === "x64" ? "" : `-${arch}`;
  const release = "release";
  if (platform === "darwin") {
    const app = join(release, `mac${suffix}`, "Caveman Code.app");
    return { app, executable: join(app, "Contents/MacOS/Caveman Code"), resources: join(app, "Contents/Resources") };
  }
  if (platform !== "linux" && platform !== "win32") throw new Error(`Unsupported desktop platform: ${platform}`);
  const dir = join(release, `${platform === "linux" ? "linux" : "win"}${suffix}-unpacked`);
  const app = join(dir, platform === "linux" ? linuxExecutable : "Caveman Code.exe");
  return { app, executable: app, resources: join(dir, "resources") };
}
