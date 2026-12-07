"use client";

import { useEffect, useId, useRef, useState } from "react";

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Renders a Mermaid diagram from our own docs. Mermaid is loaded only when a
 * diagram is on the page, runs with securityLevel "strict", and takes its colours
 * from the CSS tokens. The source stays visible as text if rendering fails.
 */
export function Mermaid({ chart }: { chart: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        // Resolve light-dark() through the browser so Mermaid gets concrete colours.
        const probe = document.createElement("span");
        document.body.append(probe);
        const resolve = (v: string) => {
          probe.style.color = `var(${v})`;
          return getComputedStyle(probe).color;
        };
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: "base",
          fontFamily: token("--font-sans"),
          themeVariables: {
            background: resolve("--surface"),
            primaryColor: resolve("--surface-raised"),
            primaryTextColor: resolve("--foreground"),
            primaryBorderColor: resolve("--primary"),
            lineColor: resolve("--muted-foreground"),
            secondaryColor: resolve("--surface"),
            tertiaryColor: resolve("--surface"),
          },
        });
        probe.remove();
        const { svg } = await mermaid.render(`m${id}`, chart);
        if (cancelled || !ref.current) return;
        const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
        ref.current.replaceChildren(document.importNode(doc.documentElement, true));
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chart, id]);

  return (
    <figure className="my-6">
      <div
        ref={ref}
        className="overflow-x-auto [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full"
        aria-hidden={!failed}
      >
        {null}
      </div>
      <details className="mt-2 text-sm text-muted-foreground" open={failed}>
        <summary className="cursor-pointer">Diagram source (text alternative)</summary>
        <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-surface-raised p-3 font-mono text-xs">
          {chart}
        </pre>
      </details>
    </figure>
  );
}
