// Ships the JSON Schemas, license and README with the npm package.
import { cpSync } from "node:fs";

cpSync(
  new URL("../../contracts/schema/", import.meta.url),
  new URL("../schema/", import.meta.url),
  { recursive: true },
);
cpSync(new URL("../../../LICENSE", import.meta.url), new URL("../LICENSE", import.meta.url));
cpSync(new URL("../../../README.md", import.meta.url), new URL("../README.md", import.meta.url));
// The skill manifest lets `stackseal integrity` check a copied skill offline.
cpSync(
  new URL("../../../skills/stackseal.manifest.json", import.meta.url),
  new URL("../dist/skill-manifest.json", import.meta.url),
);
console.log("copied schema/, LICENSE, README.md and the skill manifest");
