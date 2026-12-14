---
"stackseal": minor
---

Rule overrides can record why, and reports show every override and suppression.

- `rules` accepts `{ "level": "medium", "reason": "..." }` (or `"level": "off"`) next to the existing string form. The reason is shown in every report; a disabled rule is reported as skipped with its reason.
- Each rule result changed by the config carries `override` (level, default severity, reason). Text, Markdown and HTML reports list re-graded rules, so a re-grade no longer silently changes a severity.
- The terminal report now lists findings suppressed by exceptions, with owner, expiry and reason.
- SARIF marks re-graded results with their default severity and the reason. Suppressed findings stay out of SARIF on purpose: GitHub code scanning ignores the SARIF `suppressions` property and would open them as alerts.
- `policy validate` warns about rule overrides without a reason.
