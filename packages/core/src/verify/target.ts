import picomatch from "picomatch";
import type { RuleContext } from "../engine/types.ts";
import type { HttpClient } from "./http.ts";

export interface VerifyTarget {
  origin: URL;
  http: HttpClient;
  /** Explicit trusted-execution opt-ins: launching a browser or Chrome is never implicit. */
  browser: boolean;
  lighthouse: boolean;
  lighthouseRuns: number;
}

const MAX_ROUTES = 20;

function isStatic(route: string): boolean {
  return !/[[\]*:]/.test(route);
}

export function publicRoutes(ctx: RuleContext): string[] {
  const configured = ctx.config.verify.routes;
  const isPrivate =
    ctx.config.routes.private.length > 0
      ? picomatch(ctx.config.routes.private, { dot: true })
      : () => false;
  const discovered = ctx.profile.routes.filter((r) => r.kind === "page").map((r) => r.route);
  const candidates = configured.length > 0 ? configured : ["/", ...discovered];
  return [...new Set(candidates)].filter((r) => isStatic(r) && !isPrivate(r)).slice(0, MAX_ROUTES);
}

export function privateRoutes(ctx: RuleContext): string[] {
  const isPrivate = picomatch(ctx.config.routes.private, { dot: true });
  const discovered = ctx.profile.routes
    .filter((r) => r.kind === "page" && isPrivate(r.route))
    .map((r) => r.route);
  const literal = ctx.config.routes.private.filter(isStatic);
  return [...new Set([...discovered, ...literal])].filter(isStatic).slice(0, MAX_ROUTES);
}
