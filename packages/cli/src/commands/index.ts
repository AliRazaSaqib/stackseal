import type { Command } from "commander";
import { registerPolicy } from "./policy.ts";

/** Commands added in v0.2. Each lives in its own module. */
export function registerV2Commands(program: Command): void {
  registerPolicy(program);
}
