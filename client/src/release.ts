// The one place to edit when a release goes out. The home page, /download and
// /latest.json (which installed copies of pyros read once a day to offer an
// update; written by vite.config.ts) all come from here.
//
// `base` is the download bucket's public address, with no slash at the end.
// While it's empty the site takes emails instead of showing download buttons,
// and only invited people can download (api/invite.ts).
// The files are the ones `ide/publish_r2.py` uploads, under the same names.

const base: string = "https://pub-000aee23fdd245238254f74cf16dad3b.r2.dev";
const version = "2.3.2";

export type Download = { label: string; note: string; name: string; kind: string; mb: number; path: string; file: string };

const build = (label: string, note: string, platform: string, kind: string, mb: number): Download => {
  const name = `pyros-${version}-${platform}${kind}`;
  const path = `v${version}/${name}`;
  return { label, note, name, kind, mb, path, file: `${base}/${path}` };
};

export const release = {
  version,
  live: base !== "",
  sums: { path: `v${version}/SHA256SUMS`, file: `${base}/v${version}/SHA256SUMS` },
  windows: [
    build("Windows 10 / 11", "Installer, no administrator rights needed", "win32-x64", ".exe", 238),
    build("Windows 10 / 11", "Runs from any folder", "win32-x64", ".zip", 348),
  ],
  linux: [
    build("Ubuntu / Debian, x64", "Ubuntu 22.04 and newer", "linux-x64", ".deb", 262),
    build("Ubuntu / Debian, arm64", "Jetson, Raspberry Pi and other arm64 machines", "linux-arm64", ".deb", 240),
    build("Other Linux, x64", "Runs from any folder. On Ubuntu, use the .deb", "linux-x64", ".tar.gz", 334),
    build("Other Linux, arm64", "Runs from any folder. On Ubuntu, use the .deb", "linux-arm64", ".tar.gz", 324),
  ],
};

export const updateFeed = { version, url: "https://www.getpyros.com/download" };
