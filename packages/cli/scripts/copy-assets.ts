// Ships the JSON Schemas, license and README with the npm package.
import { cpSync, readFileSync, writeFileSync } from "node:fs";

cpSync(
  new URL("../../contracts/schema/", import.meta.url),
  new URL("../schema/", import.meta.url),
  { recursive: true },
);
cpSync(new URL("../../../LICENSE", import.meta.url), new URL("../LICENSE", import.meta.url));
// npm renders the README outside the repository, so relative links point at GitHub.
const REPO = "https://github.com/AliRazaSaqib/stackseal/blob/main/";
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8").replace(
  /\]\((?!https?:|#|mailto:)([^)\s]+)\)/g,
  (_, target: string) => `](${REPO}${target.replace(/^\.\//, "")})`,
);
writeFileSync(new URL("../README.md", import.meta.url), readme);
// The skill manifest lets `stackseal integrity` check a copied skill offline.
cpSync(
  new URL("../../../skills/stackseal.manifest.json", import.meta.url),
  new URL("../dist/skill-manifest.json", import.meta.url),
);
console.log("copied schema/, LICENSE, README.md and the skill manifest");
