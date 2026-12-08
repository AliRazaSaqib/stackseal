import type { Command } from "commander";
import { registerAdr } from "./adr.ts";
import { registerAdd, registerCreate } from "./bootstrap.ts";
import { registerGraph } from "./graph.ts";
import { registerIntegrity } from "./integrity.ts";
import { registerMemory } from "./memory.ts";
import { registerPolicy } from "./policy.ts";
import { registerReview } from "./review.ts";

/** Commands added in v0.2. Each lives in its own module. */
export function registerV2Commands(program: Command): void {
  registerPolicy(program);
  registerMemory(program);
  registerGraph(program);
  registerReview(program);
  registerAdr(program);
  registerIntegrity(program);
  registerCreate(program);
  registerAdd(program);
}
