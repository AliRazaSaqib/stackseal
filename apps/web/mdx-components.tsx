import type { MDXComponents } from "mdx/types";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { Mermaid } from "@/components/mermaid";

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** Base components for every MDX/Markdown file. Link rewriting happens per page (see app/docs). */
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    pre: ({ children, ...props }) => {
      const child = children as ReactElement<{ className?: string; children?: ReactNode }>;
      if (isValidElement(child) && child.props.className === "language-mermaid") {
        return <Mermaid chart={textOf(child.props.children).trim()} />;
      }
      return <pre {...props}>{children}</pre>;
    },
    ...components,
  };
}
