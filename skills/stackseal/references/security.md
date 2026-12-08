# Application security by design

## Contents

- Threat model (STRIDE)
- Checklist by area: auth, authorization, sessions, input, output, headers, APIs, secrets, uploads, logging
- AI application security
- What StackSeal checks automatically

These checklists are aligned with OWASP ASVS 5.0 and the OWASP Top 10. Automated checks cannot certify ASVS conformance; say "aligned with" and never "compliant".

## Threat model (STRIDE)

For each trust boundary (browser to server, server to database, server to third-party API, server to LLM, admin to app), record:

| Threat                 | Ask                                             | Typical mitigation                                                                             |
| ---------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Spoofing               | Can someone act as another user or service?     | Maintained auth library, MFA for admins, verified webhook signatures                           |
| Tampering              | Can input change data it should not?            | Server-side validation (schemas), authorization on every write, integrity checks               |
| Repudiation            | Can an action be denied later?                  | Audit log of security-relevant actions (who, what, when) without secrets                       |
| Information disclosure | Can data leak to the wrong user or the browser? | Object-level authorization, server-only modules, no secrets in public env vars, generic errors |
| Denial of service      | Can one client exhaust resources?               | Rate limits, request size limits, pagination caps, timeouts                                    |
| Elevation of privilege | Can a user reach admin functions?               | Deny by default, role checks in server code, UI hiding is not authorization                    |

Write down the assets, entry points, mitigations, residual risks and owners. Keep it short and next to the code: the "Security model" section of `docs/architecture.md` (created by the bootstrap), or `docs/SECURITY_ARCHITECTURE.md` in projects without one.

## Security pass for every change

Before writing code that touches one of these, answer the questions; the answers become the code.

| The change touches                               | Answer                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| A form, query string, webhook or upload          | Which schema validates it on the server? What are the size and type limits?                       |
| A page, action or API that reads or changes data | Who may do this to _this_ record? Where is that checked on the server? What does a denial return? |
| Sign-in, sessions, roles                         | Is it the maintained library's flow? Cookie flags, rotation, rate limits?                         |
| Personal or payment data                         | Is it needed? Who can read it? Is it kept out of logs, URLs, analytics and client bundles?        |
| An external call or URL from the user            | Is the host allow-listed? Timeout? What if it fails or returns garbage?                           |
| A secret or env variable                         | Server-only? Not behind a public prefix? Documented in `.env.example` by name only?               |
| A new dependency                                 | Is it needed, maintained and widely used? Is the version bounded and in the lockfile?             |

If an answer is "nowhere" or "not sure", fix that first or tell the user it is an open risk.

## Checklist

**Authentication**

- Use a maintained library or identity provider (Auth.js, Clerk, Supabase Auth, Auth0, Better Auth, Keycloak and similar). Do not hand-roll password storage.
- Demo or static credentials are development-only and must fail closed in production. Example: throw at startup if `NODE_ENV === "production"` and demo auth is enabled. Test that path.
- Test failure paths: wrong password, expired session, locked account, password reset with a reused token.

**Authorization**

- Enforce it on the server for every route handler, server action, API route and data query. Check the object, not just the role: "can _this_ user read _this_ invoice?"
- Multi-tenant: derive the tenant from the session, never from client input, and scope every query by it.
- Deny by default; add a test where an authorization check fails for each sensitive operation.

**Sessions and cookies**

- `HttpOnly; Secure; SameSite=Lax` (or `Strict`), short expiry, rotation on login and privilege change, server-side revocation.
- Do not store access tokens in `localStorage`. Use CSRF protection for cookie-authenticated state-changing requests where the framework does not provide it (Next.js Server Actions check Origin; custom route handlers do not).

**Input and output**

- Validate every external input at the trust boundary with a schema (zod, valibot): body, query, params, headers, webhooks, file metadata.
- Use parameterized queries or an ORM, never string-built SQL.
- Rely on framework escaping. Avoid raw HTML sinks (SEC001); if HTML is unavoidable, sanitise with DOMPurify at the sink.
- Redirects go to allow-listed paths only. Outbound fetches to user-supplied URLs need an allow-list (SSRF).
- Build file paths from IDs, never from user-supplied names (path traversal).

**Security headers** (SEC006). Configure them, then verify them on the deployed response (`curl -I`):
`Content-Security-Policy` (start with `Content-Security-Policy-Report-Only`), `Strict-Transport-Security` (HTTPS only), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'` or `X-Frame-Options: DENY`, and `Permissions-Policy`.

**APIs**

- Typed request and response contracts, auth on every endpoint, request size limits, rate limits, capped pagination, idempotency keys for payments and other side effects.
- Errors: generic message plus a correlation ID for the client; details only in server logs.
- CORS: explicit origins, never `*` with credentials.

**Secrets and environment** (SEC003, SEC004, SEC005)

- Secrets live only in server code and environment variables. Public prefixes (`NEXT_PUBLIC_`, `VITE_`, `NUXT_PUBLIC_`…) are inlined into the bundle.
- Commit `.env.example` with names and no values. Git-ignore `.env*.local`.
- A leaked key must be rotated; deleting the commit is not enough.

**Uploads**: check type by content (not by extension), enforce size limits, store outside the web root or in object storage with private ACLs, generate random names, and serve with `Content-Disposition` where appropriate.

**Logging and privacy**: structured logs, redact tokens, passwords and personal data, document retention and deletion, collect the minimum.

**Supply chain**: one lockfile (DEP001), bounded registry versions (DEP002), `npm ci` or `--frozen-lockfile` in CI, OSV-Scanner or `npm audit` (EXT001), Gitleaks (EXT002), Semgrep (EXT003). Pin GitHub Actions to commit SHAs and give workflows least-privilege `permissions:`.

## AI application security

- Keep model calls server-side. API keys never reach the client.
- Treat retrieved documents, web pages, tool output and user files as untrusted data. Keep them separate from system instructions and never let them grant permissions.
- Authorize tool calls per user and per action. Require human confirmation for destructive or financial actions.
- RAG: filter retrieval by the caller's tenant and permissions _before_ the model sees anything.
- Validate model output (schemas) before rendering it as HTML or acting on it.
- MCP: connect only to trusted servers, grant least-privilege scopes, and review the tool descriptions.

## What StackSeal checks automatically

SEC001 raw HTML sinks · SEC002 dynamic code execution · SEC003 hard-coded secrets · SEC004 committed env files · SEC005 secrets behind public env prefixes · SEC006 security-header configuration · SEC013 Server Actions, route handlers and Nuxt server handlers with no authentication check (potential; writes medium, reads low) · ARC002 client components importing server-only code · EXT001–003 external scanners (reported as unavailable when they are not installed).

SEC013 only sees whether a session check is **present** in the handler (or a Nuxt server middleware); it cannot tell whether the check is right or whether the user may touch that specific record. The CLI does **not** verify authorization logic, session configuration, CSRF, rate limits or business logic. These need manual review, and you must label them `manual`.
