import fs from "node:fs";

const patchUrl = new URL("../paperloom-app-patch.b64", import.meta.url);
const patch = JSON.parse(Buffer.from(fs.readFileSync(patchUrl, "utf8").trim(), "base64").toString("utf8"));
const target = "src/App.tsx";
let source = fs.readFileSync(target, "utf8");

for (const { old, new: replacement } of patch.replacements) {
  const count = source.split(old).length - 1;
  if (count !== 1) throw new Error(`Expected exactly one match, found ${count}: ${old.slice(0, 80)}`);
  source = source.replace(old, () => replacement);
}

fs.writeFileSync(target, source);
for (const file of [".github/scripts/apply-app-patch.mjs", ".github/paperloom-app-patch.b64", ".github/workflows/apply-app-patch.yml"]) {
  fs.rmSync(file, { force: true });
}
console.log("Applied app patch and removed the one-time patch files.");
