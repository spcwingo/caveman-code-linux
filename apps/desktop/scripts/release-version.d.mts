export declare function releaseVersion(value: string): string;
export declare function releaseChannel(version: string): "latest" | "nightly";
export declare function linuxUpdateManifest(version: string, arch: string): string;
