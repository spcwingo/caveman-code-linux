import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  linuxUpdateManifest,
  releaseChannel,
  releaseVersion,
} from "../scripts/release-version.mjs";

const workflow = readFileSync(
  new URL("../../../.github/workflows/desktop-release-binary.yml", import.meta.url),
  "utf8",
);
const packaging = readFileSync(new URL("../scripts/package.mjs", import.meta.url), "utf8");

describe("Linux release updater contract", () => {
  it("normalizes pushed tags and manual versions", () => {
    expect(releaseVersion("desktop-v0.0.2")).toBe("0.0.2");
    expect(releaseVersion("v0.0.3-nightly.20261227.1")).toBe("0.0.3-nightly.20261227.1");
    expect(releaseVersion("0.0.4")).toBe("0.0.4");
    expect(() => releaseVersion("desktop-main")).toThrow(/not a version/);
  });

  it("names stable and nightly manifests for each Linux architecture", () => {
    expect(releaseChannel("0.0.4")).toBe("latest");
    expect(releaseChannel("0.0.5-nightly.20261227.1")).toBe("nightly");
    expect(linuxUpdateManifest("0.0.4", "x64")).toBe("latest-linux.yml");
    expect(linuxUpdateManifest("0.0.5-nightly.20261227.1", "arm64")).toBe(
      "nightly-linux-arm64.yml",
    );
  });

  it("writes the nightly channel into electron-builder's publish configuration", () => {
    expect(packaging).toContain("const updateChannel = version === undefined ? undefined : releaseChannel(version);");
    expect(packaging).toContain("...(updateChannel === \"nightly\" ? { channel: updateChannel } : {}),");
  });

  it("packages each architecture on a matching Linux runner", () => {
    expect(workflow).toContain("runs-on: ${{ matrix.runner }}");
    expect(workflow).toContain("runner: ubuntu-24.04");
    expect(workflow).toContain("runner: ubuntu-24.04-arm");
    expect(workflow).toContain('test "$(node -p process.arch)" = "${{ matrix.arch }}"');
  });

  it("uploads the manifests electron-updater reads", () => {
    expect(workflow).toContain(
      'MANIFEST="$(node apps/desktop/scripts/release-version.mjs --manifest "$VERSION"',
    );
    expect(workflow).toContain('echo "manifest=$MANIFEST" >> "$GITHUB_OUTPUT"');
    expect(workflow).toContain(
      'for artifact in Caveman-Code-*.AppImage Caveman-Code-*.deb "$MANIFEST";',
    );
    expect(workflow).toContain('gh release upload "$TAG" "$artifact" --clobber');
  });

  it("uses the pushed tag instead of a stale hard-coded version", () => {
    expect(workflow).toContain("VERSION_INPUT: ${{ github.event.inputs.version || github.ref_name }}");
    expect(workflow).toContain("release-version.mjs");
    expect(workflow).not.toContain("CAVEMAN_APP_VERSION=${{ github.event.inputs.version || '0.0.1' }}");
  });

  it("accepts nightly tags and creates prereleases with their channel manifest", () => {
    expect(workflow).toContain('"v*-nightly.*"');
    expect(workflow).toContain("--manifest");
    expect(workflow).toContain('TAG="v${VERSION}"');
    expect(workflow).toContain("--prerelease");
  });
});
