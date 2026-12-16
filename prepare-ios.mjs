import { build } from "esbuild";
import { mkdirSync, copyFileSync } from "node:fs";
const origin = process.env.ERGFLOW_ORIGIN || "";
if (
  origin &&
  (!origin.startsWith("https://") || new URL(origin).origin !== origin)
)
  throw Error("Use a bare HTTPS origin");
mkdirSync("www", { recursive: true });
for (const file of [
  "index.html",
  "style.css",
  "lake.svg",
  "icon.png",
  "manifest.webmanifest",
])
  copyFileSync(file, "www/" + file);
await build({
  entryPoints: ["native.js"],
  outfile: "www/app.js",
  bundle: true,
  format: "esm",
  target: "safari15",
  define: { ERGFLOW_ORIGIN: JSON.stringify(origin) },
});
