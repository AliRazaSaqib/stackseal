// Ships the JSON Schemas and license with the npm package.
// packages/cli/README.md is maintained by hand: it is the npm page, with absolute links.
import { cpSync } from "node:fs";

cpSync(
  new URL("../../contracts/schema/", import.meta.url),
  new URL("../schema/", import.meta.url),
  { recursive: true },
);
cpSync(new URL("../../../LICENSE", import.meta.url), new URL("../LICENSE", import.meta.url));
// The skill manifest lets `stackseal integrity` check a copied skill offline.
cpSync(
  new URL("../../../skills/stackseal.manifest.json", import.meta.url),
  new URL("../dist/skill-manifest.json", import.meta.url),
);
console.log("copied schema/, LICENSE and the skill manifest");
