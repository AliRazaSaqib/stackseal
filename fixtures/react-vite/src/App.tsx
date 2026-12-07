// Deliberate issues: raw HTML sink, missing alt, inline colour, arbitrary Tailwind colour, positive tabindex, eval.
import { helper } from "./helper";

export function App({ html, code }: { html: string; code: string }) {
  setTimeout("alert(1)", 10);
  eval(code);
  return (
    <div className="bg-[#1e293b] p-4" style={{ color: "#ff0000", padding: 4 }}>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <img src="/logo.png" />
      <button tabIndex={3}>{helper()}</button>
    </div>
  );
}
