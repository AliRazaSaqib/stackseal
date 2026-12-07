import { formatCount } from "./lib/format";

// Untrusted text is rendered as text (no dangerouslySetInnerHTML), images have alt
// text, and colours come from tokens.css.
export function App() {
  return (
    <main>
      <h1>StackSeal React example</h1>
      <p className="muted">{formatCount(1200)} checks run, all from tokens and semantic HTML.</p>
      <img src="/logo.svg" alt="Example logo" width={64} height={64} />
    </main>
  );
}
