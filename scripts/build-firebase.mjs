import { cp, mkdir, rm } from "node:fs/promises";
import { build } from "esbuild";

const output = new URL("../firebase-public/", import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of [
  "index.html",
  "style.css",
  "pm.js",
  "lake.svg",
  "icon.png",
  "manifest.webmanifest",
]) {
  await cp(new URL(`../${file}`, import.meta.url), new URL(file, output));
}
await build({
  entryPoints: [new URL("../app.js", import.meta.url).pathname],
  outfile: new URL("app.js", output).pathname,
  bundle: true,
  format: "esm",
  target: "safari15",
});
console.log("Firebase Hosting build created in firebase-public/");
