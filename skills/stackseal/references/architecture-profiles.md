# Architecture profiles and blueprints

Pick the **smallest** profile that covers the real risk. Write it into `stackseal.config.json` (`"profile"`); it sets the gate threshold.

| Profile    | Use when                                              | Structure                                                                                                                     | Gate blocks on |
| ---------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------- |
| Minimal    | Prototype, demo, internal spike, no real user data    | Flat `src/`, framework defaults, one token file                                                                               | critical       |
| MVP        | First real users, single team, limited sensitive data | Feature folders, typed API layer, auth library, tests for core flows                                                          | critical       |
| Standard   | Production app with accounts or payments              | Feature modules with public entry points, `architecture.boundaries`, server-side authorization everywhere, CI gate            | high           |
| Enterprise | Multi-tenant, regulated data, several teams           | Standard, plus tenant isolation tests, required checks (`gate.requiredChecks`), external scanners, ADRs, owners on exceptions | medium         |

Signals that justify moving up a profile: personal or financial data, multi-tenancy, admin capabilities, several teams, or compliance obligations. None of these present: stay small.

## Feature module layout (MVP and above)

`stackseal init --bootstrap` creates this layout in the framework's own locations and writes the folder map to `docs/architecture.md`; follow that file in a bootstrapped project. The generic shape:

```
src/features/<feature>/
  index.ts          # public API: the only file other features may import
  components/
  server/           # data access, actions; marked `import "server-only"` in Next.js
  schemas.ts        # zod (or similar) schemas for inputs and outputs
  <feature>.test.ts
src/shared/         # design-system components, utilities, no feature imports
```

Enforce it with `architecture.boundaries`:

```json
{ "from": "src/features/billing/**", "disallow": ["src/features/!(billing)/**/!(index).ts"] }
```

## Blueprints

`stackseal init --bootstrap --blueprint <id>` starts from these. Requirements (`auth`, `personal-data`, `payments`, `multi-tenant`, `compliance`, `several-teams`) can only raise the starting profile.

| Blueprint                                | Starts at  | Public site | Private routes                                 |
| ---------------------------------------- | ---------- | ----------- | ---------------------------------------------- |
| `portfolio`, `marketing`                 | Minimal    | yes         | none                                           |
| `content`                                | MVP        | yes         | none                                           |
| `auth`                                   | MVP        | yes         | `/account/**`, `/dashboard/**`                 |
| `internal-tool`                          | MVP        | no          | everything                                     |
| `saas`                                   | Standard   | yes         | `/dashboard/**`, `/settings/**`, `/account/**` |
| `ecommerce`                              | Standard   | yes         | `/account/**`, `/checkout/**`, `/cart/**`      |
| `customer-portal`                        | Standard   | yes         | `/portal/**`, `/account/**`                    |
| `ai-app`                                 | Standard   | yes         | `/app/**`, `/settings/**`                      |
| `admin-dashboard`, `analytics-dashboard` | Standard   | no          | everything                                     |
| `enterprise`                             | Enterprise | no          | everything                                     |

- **SaaS / customer portal:** auth library, organisation or tenant model, server-side authorization helper used by every route handler or server action, audit log for admin actions, billing webhooks verified by signature and idempotent.
- **Reporting dashboard / admin:** typed widget registry (`{ id, title, query, chart, empty, error }`), reusable chart components bound to token-based palettes, filters in the URL, server-side pagination, no drag-and-drop unless requested. All routes private (`publicSite: false` if nothing is public).
- **Ecommerce:** product pages statically rendered or ISR, Product JSON-LD from real data only, canonical URLs per variant strategy, payment provider hosted fields (never handle raw card data).
- **Marketing / portfolio / content:** static generation, full SEO stack (metadata, sitemap, robots, OG images), MDX or a headless CMS, minimal client JavaScript.
- **Multi-tenant enterprise:** tenant ID derived from the session server-side (never from the request body), row-level isolation tests, per-tenant rate limits, data retention policy.
- **AI apps:** model calls on the server only, tool calls authorized per user, retrieved content treated as untrusted (see the AI section in [security.md](security.md)), output validated before rendering or acting.

Choose a blueprint from the requirements. If none fits, say so and design from the profile.
