// Adds GitHub-style ids to h2–h4 so docs headings can be linked to.
// Tiny on purpose: one tree walk, no dependencies.

function text(node) {
  if (node.type === "text") return node.value;
  return (node.children ?? []).map(text).join("");
}

export function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

export default function rehypeSlug() {
  return (tree) => {
    const seen = new Map();
    const walk = (node) => {
      if (node.type === "element" && /^h[2-4]$/.test(node.tagName) && !node.properties?.id) {
        const base = slugify(text(node)) || "section";
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        node.properties = { ...node.properties, id: n ? `${base}-${n}` : base };
      }
      for (const child of node.children ?? []) walk(child);
    };
    walk(tree);
  };
}
