// Writes JSON Schemas for the public contracts. Run with Node >= 22.18 (type stripping).
import { writeFileSync } from "node:fs";
import { z } from "zod";
import { GraphExport, Report, StackSealConfig } from "../src/index.ts";

const out = new URL("../schema/", import.meta.url);
const targets = [
  ["config.schema.json", StackSealConfig, "StackSeal configuration (stackseal.config.json)"],
  ["report.schema.json", Report, "StackSeal report"],
  ["graph.schema.json", GraphExport, "StackSeal dependency graph (stackseal graph --format json)"],
] as const;

for (const [file, schema, title] of targets) {
  const json = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" });
  const doc = { title, ...json };
  writeFileSync(new URL(file, out), JSON.stringify(doc, null, 2) + "\n");
  console.log(`wrote schema/${file}`);
}
