const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

/** Normalize a GitHub tag or workflow input to the version electron-builder packages. */
export function releaseVersion(value) {
  const version = value.replace(/^desktop-v/, "").replace(/^v/, "");
  if (!VERSION.test(version)) throw new Error(`${value} is not a version`);
  return version;
}

/** The electron-updater channel encoded in a Linux release version. */
export function releaseChannel(version) {
  return version.includes("-nightly.") ? "nightly" : "latest";
}

/** The manifest electron-updater requests for a release and host architecture. */
export function linuxUpdateManifest(version, arch) {
  if (arch !== "x64" && arch !== "arm64") throw new Error(`${arch} is not a Linux architecture`);
  return `${releaseChannel(version)}-linux${arch === "arm64" ? "-arm64" : ""}.yml`;
}

if (process.argv[1]?.endsWith("release-version.mjs")) {
  const [first, second, third] = process.argv.slice(2);
  const mode = first === "--manifest" ? first : undefined;
  const value = mode === undefined ? first : second;
  const arch = mode === undefined ? undefined : third;
  if (value === undefined) throw new Error("a release tag or version is required");
  const version = releaseVersion(value);
  console.log(mode === "--manifest" ? linuxUpdateManifest(version, arch) : version);
}
