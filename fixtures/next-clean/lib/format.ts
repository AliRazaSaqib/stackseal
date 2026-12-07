import type { Session } from "./types";
export function formatTitle(s: string, _session?: Session): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
