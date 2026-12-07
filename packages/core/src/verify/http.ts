import { StackSealError } from "../errors.ts";
import { VERSION } from "../version.ts";

export interface HttpResponse {
  url: string;
  status: number;
  /** Lower-cased header names. */
  headers: Record<string, string>;
  body: string;
  /** Location header of a 3xx, resolved. Redirects are recorded, never followed. */
  location?: string | undefined;
  error?: string | undefined;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
export const MAX_BODY_BYTES = 5 * 1024 * 1024;

/**
 * Rendered checks only talk to the origin the user passed. Loopback-only by
 * default so a typo cannot point StackSeal at someone else's production site.
 */
export function parseTarget(raw: string, allowRemote: boolean): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new StackSealError("INVALID_ARGUMENT", `--url is not a valid URL: ${raw}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new StackSealError("INVALID_ARGUMENT", "--url must use http or https");
  }
  if (url.username || url.password) {
    throw new StackSealError("INVALID_ARGUMENT", "--url must not contain credentials");
  }
  if (!allowRemote && !LOOPBACK.has(url.hostname)) {
    throw new StackSealError(
      "INVALID_ARGUMENT",
      `--url host ${url.hostname} is not local. Pass --allow-remote to check a remote deployment you own.`,
    );
  }
  url.pathname = "/";
  url.search = "";
  url.hash = "";
  return url;
}

export class HttpClient {
  readonly origin: URL;
  private readonly cache = new Map<string, Promise<HttpResponse>>();
  private readonly timeoutMs: number;

  constructor(origin: URL, timeoutMs = 15_000) {
    this.origin = origin;
    this.timeoutMs = timeoutMs;
  }

  urlFor(route: string): string {
    return new URL(route, this.origin).toString();
  }

  get(route: string): Promise<HttpResponse> {
    const url = this.urlFor(route);
    let p = this.cache.get(url);
    if (!p) {
      p = this.fetchOnce(url);
      this.cache.set(url, p);
    }
    return p;
  }

  private async fetchOnce(url: string): Promise<HttpResponse> {
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "manual",
        credentials: "omit",
        headers: {
          "user-agent": `StackSeal/${VERSION} (rendered checks)`,
          accept: "text/html,*/*;q=0.5",
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      const headers: Record<string, string> = {};
      res.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
      const body = await readCapped(res);
      const loc = headers.location ? new URL(headers.location, url).toString() : undefined;
      return { url, status: res.status, headers, body, ...(loc ? { location: loc } : {}) };
    } catch (e) {
      return { url, status: 0, headers: {}, body: "", error: (e as Error).message.slice(0, 300) };
    }
  }
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
