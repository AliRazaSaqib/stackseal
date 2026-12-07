# Accessibility and performance

## Accessibility: WCAG 2.2 AA

Automated tools (StackSeal static rules, axe-core) catch only part of the WCAG failures. **Never claim conformance from automated results.** Report the automated and the manual results separately.

Static checks in StackSeal: ACC001 image `alt`, ACC002 `<html lang>`, ACC003 positive `tabindex`.

Manual checks (label them `manual`):

- **Keyboard:** every action reachable with Tab, Shift+Tab, Enter, Space and Escape; no keyboard traps; logical focus order; a visible focus indicator that is not obscured (2.4.11).
- **Semantics:** native elements first (`<button>`, `<a href>`, `<label>`), landmarks (`header`, `nav`, `main`), headings in order, ARIA only to fill gaps.
- **Forms:** visible labels, errors tied to fields (`aria-describedby`) and announced, no reliance on placeholder text, no redundant re-entry (3.3.7), accessible authentication without cognitive tests (3.3.8).
- **Contrast:** 4.5:1 for text, 3:1 for large text and UI components, in both themes.
- **Dynamic content:** status messages through `role="status"` or `aria-live`, focus management on route change and in dialogs.
- **Charts:** a text summary or data table alternative; do not rely on colour alone.
- **Motion:** honour `prefers-reduced-motion`; nothing flashes more than 3 times per second.
- **Target size:** at least 24×24 CSS px (2.5.8).

## Performance

Targets, measured at the 75th percentile of **field** data (CrUX, RUM): LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1. Lighthouse is **lab** data. A Lighthouse score of 90 or more is a target, not a guarantee, and lab data is not field data.

When you measure (only with approval, against a production build):

- Run mobile and desktop separately, at least 3 runs each, and report the median.
- Record the URL, build commit, Lighthouse version, throttling settings and machine.
- Never invent or estimate scores. If you did not measure, say `unavailable`.

Common fixes: server-render or prerender the LCP element; `next/image` or `NuxtImg` with explicit sizes and `priority` or `fetchpriority="high"` on the hero image; self-hosted, subset fonts with `font-display: swap` (`next/font`); split client bundles and lazy-load below-the-fold widgets; avoid layout shifts by reserving space; cache static assets immutably; keep third-party scripts deferred.

Performance and browser-based accessibility guards (Lighthouse, Playwright, axe-core) are planned for a later StackSeal phase. Until then they are `unavailable` in reports.
