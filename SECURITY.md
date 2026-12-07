# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through [GitHub Security Advisories](https://github.com/AliRazaSaqib/stackseal/security/advisories/new). Do not open public issues for them. Include the version, a minimal reproduction and the impact. We aim to acknowledge reports within 5 working days.

Supported versions: the latest minor release only (currently 0.1.x, pre-release).

## StackSeal's own security model

StackSeal analyses **untrusted repositories**, so it is designed to be safe to point at hostile code:

| Threat                                       | Mitigation                                                                                                                                                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Code execution through the analysed project  | No project code, scripts, configs or plugins are executed or imported. Configuration is JSON, validated by a schema, never `require`d. TypeScript, Vue and HTML are _parsed_, never evaluated.                               |
| Command injection                            | By default the only subprocess is `git`, run via `execFile` with an argument array, no shell, a timeout and an output cap. User-supplied git refs are validated against a strict pattern and refused if they start with `-`. |
| Reading outside the project                  | Symlinks are never followed (they are listed and skipped). Every read checks that the path stays inside the root.                                                                                                            |
| Resource exhaustion                          | Files over 1 MiB and binary files are skipped; at most 25,000 files are scanned; cycle detection is iterative.                                                                                                               |
| Secret disclosure                            | Secret findings show only a short prefix and the length. Fingerprints use a truncated hash. `doctor` reads env var **names** from `.env.example` and never values. Reports omit absolute paths.                              |
| Malicious report or terminal injection       | Imported reports are validated against the schema. Markdown output escapes HTML and Markdown syntax, and terminal output strips control characters.                                                                          |
| Rendered checks (`--url`)                    | Opt-in. Loopback hosts only unless `--allow-remote`; `http`/`https` only; no cookies or credentials; redirects recorded, not followed; timeouts and a 5 MB body cap. Only static routes are requested.                       |
| Browser checks (`--browser`, `--lighthouse`) | Opt-in, after `--url`. Chromium runs headless with service workers blocked, and the axe run blocks requests to other origins. Lighthouse loads the page as a visitor would, so the page's own third-party requests do run.   |
| Supply chain                                 | Exact dependency versions, a committed lockfile, no install scripts allowed (`allowBuilds: {}`), and optional scanners that are detected on PATH but never downloaded.                                                       |

### Privacy

Without `--url`, StackSeal makes no network requests. It never has telemetry. Reports are written only where you tell it (`--output`, `--save` → `.stackseal/reports/`, `baseline` → `.stackseal/baseline.json`, `--cache` → `.stackseal/cache/`, `dna --save` → `.stackseal/dna.json`, `decision add` → `.stackseal/decisions.json`). Add `.stackseal/reports/` to `.gitignore`; commit the baseline only if your team wants a shared one.

### What StackSeal does not claim

Its findings are static evidence. A clean report is not a security certification and does not establish OWASP ASVS or WCAG conformance. Authorization logic, business rules and deployed headers still need manual review and runtime testing.
