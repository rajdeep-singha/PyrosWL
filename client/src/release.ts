// The one place to edit when a release goes out. The home page, /download and
// /latest.json (which installed copies of pyros read once a day to offer an
// update; written by vite.config.ts) all come from here.
//
// `base` is the download bucket's public address, with no slash at the end.
// While it's empty the site takes emails instead of showing download buttons.
// The files are the ones `ide/publish_r2.py` uploads, under the same names.

const base: string = "https://pub-000aee23fdd245238254f74cf16dad3b.r2.dev";
const version = "2.2.1";

export type Download = { label: string; note: string; name: string; kind: string; mb: number; file: string };

const build = (label: string, note: string, platform: string, kind: string, mb: number): Download => {
  const name = `pyros-${version}-${platform}${kind}`;
  return { label, note, name, kind, mb, file: `${base}/v${version}/${name}` };
};

export const release = {
  version,
  live: base !== "",
  sums: `${base}/v${version}/SHA256SUMS`,
  windows: [
    build("Windows 10 / 11", "Installer, no administrator rights needed", "win32-x64", ".exe", 227),
    build("Windows 10 / 11", "Runs from any folder", "win32-x64", ".zip", 343),
  ],
  linux: [
    build("Ubuntu / Debian, x64", "Ubuntu 22.04 and newer", "linux-x64", ".deb", 252),
    build("Ubuntu / Debian, arm64", "Jetson, Raspberry Pi and other arm64 machines", "linux-arm64", ".deb", 226),
    build("Other Linux, x64", "Runs from any folder. On Ubuntu, use the .deb", "linux-x64", ".tar.gz", 330),
    build("Other Linux, arm64", "Runs from any folder. On Ubuntu, use the .deb", "linux-arm64", ".tar.gz", 316),
  ],
};

export const updateFeed = { version, url: "https://www.getpyros.com/download" };
