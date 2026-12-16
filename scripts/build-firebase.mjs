import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const output = new URL("../firebase-public/", import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of [
  "index.html",
  "style.css",
  "app.js",
  "pm.js",
  "lake.svg",
  "icon.png",
  "manifest.webmanifest",
]) {
  await cp(new URL(`../${file}`, import.meta.url), new URL(file, output));
}
const pagePath = new URL("index.html", output);
const page = await readFile(pagePath, "utf8");
await writeFile(
  pagePath,
  page.replace(
    '<script type="module" src="app.js"></script>',
    '<script>window.ERG_STATIC_HOSTING=true</script><script type="module" src="app.js"></script>',
  ),
);
console.log("Firebase static guest build created in firebase-public/");
