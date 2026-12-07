// Type-only import back into format.ts: not a runtime cycle.
import type { formatTitle } from "./format";
export interface Session { user: string; fmt?: typeof formatTitle }
