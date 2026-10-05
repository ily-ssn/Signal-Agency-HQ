// usage: node stills.mjs <compId> <out-prefix> <t1,t2,...>
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import path from "node:path";
const [comp, prefix, times, scale = "0.5"] = process.argv.slice(2);
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const browserExecutable = process.env.BROWSER;
const composition = await selectComposition({ serveUrl, id: comp, browserExecutable });
for (const s of times.split(",")) {
  const frame = Math.min(composition.durationInFrames - 1, Math.round(parseFloat(s) * composition.fps));
  await renderStill({ serveUrl, composition, frame, output: `${prefix}_${s.padStart(5, "0")}.jpg`, imageFormat: "jpeg", jpegQuality: 85, scale: parseFloat(scale), browserExecutable });
}
console.log("ok");
