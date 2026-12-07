/**
 * JSON-LD must be emitted as raw script text: React would HTML-escape quotes in
 * children. The data is our own static object, and "<" is escaped so the content
 * can never close the script element.
 */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
