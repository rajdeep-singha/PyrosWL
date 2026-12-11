// The one place to edit when a release goes out.
//
// While `live` is false the site shows the platforms and an email form
// ("send me the download") instead of download buttons. Flip it to true once
// the files below answer, and the download buttons appear everywhere.
//
// `includedModel` lists pyros's own hosted model among the models. Turn it on
// once the gateway answers, as the IDE itself does.

const base = "https://downloads.getpyros.com"; // the R2 bucket's public URL

export const release = {
  version: "2.2.0",
  live: false,
  includedModel: false,
  linux: [
    { label: "Ubuntu / Debian · x64", file: `${base}/2.2.0/pyros-2.2.0-linux-x64.deb`, kind: ".deb" },
    { label: "Ubuntu / Debian · arm64", file: `${base}/2.2.0/pyros-2.2.0-linux-arm64.deb`, kind: ".deb" },
    { label: "Any Linux · x64", file: `${base}/2.2.0/pyros-2.2.0-linux-x64.tar.gz`, kind: ".tar.gz" },
    { label: "Any Linux · arm64", file: `${base}/2.2.0/pyros-2.2.0-linux-arm64.tar.gz`, kind: ".tar.gz" },
  ],
  windows: [
    { label: "Windows 10 / 11 · x64", file: `${base}/2.2.0/pyros-2.2.0-windows-x64.zip`, kind: ".zip" },
  ],
};
