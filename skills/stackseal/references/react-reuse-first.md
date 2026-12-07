# React and Next.js: reuse first

Apply this whenever you add or change a component, page, form, modal, hook, utility or service in a React or Next.js project, not only when asked for an audit. Scale it to the change: a one-line fix needs a quick look, not a planning document.

## Before you write code

1. Restate the requirement in one sentence.
2. Search for what already exists: shared UI (`components/ui`, `shared/`), the owning feature folder, hooks, utilities, services and schemas. Search by responsibility and by JSX shape, not only by file name.
3. For each candidate, read its props, its default values and its consumers (`stackseal impact <file>` lists the modules, routes and tests that depend on it).
4. Pick one strategy and say why in one line:

| Strategy      | Use when                                                              |
| ------------- | --------------------------------------------------------------------- |
| **REUSE**     | An existing component already does it                                 |
| **CONFIGURE** | Its existing props cover the new case                                 |
| **EXTEND**    | A backward-compatible change covers it (optional prop, new variant)   |
| **COMPOSE**   | Existing pieces combined give the result                              |
| **REFACTOR**  | Two or more copies exist and one shared abstraction has a clear owner |
| **CREATE**    | Nothing fits, or reuse would couple unrelated business concepts       |

Do not force reuse: a shared component must not absorb unrelated responsibilities, and two things that look alike can still be different business concepts.

## Extending without breaking consumers

- Add optional props with defaults that keep today's behaviour. Prefer a typed `variant` (`"primary" | "secondary" | "destructive"`) or composition (`children`, slots) over piles of booleans.
- Never rename, remove or change a required prop, callback signature or default without listing every consumer, updating them, and adding a regression test.
- A destructive button is a `variant`, not a new `DeleteButton`. A feature-specific component is right when it owns behaviour (confirmation, permissions, business rules).

## Size and complexity limits

StackSeal measures these on every audit (`stackseal audit --architecture`); thresholds live in `react` in `stackseal.config.json`.

| Rule   | Checks                                                                                              | Defaults                               |
| ------ | --------------------------------------------------------------------------------------------------- | -------------------------------------- |
| ARC004 | Meaningful lines per component and per file (blank and comment lines excluded)                      | preferred 250, max 300, file 400       |
| ARC005 | Branches, JSX depth, state hooks, effects, props                                                    | 25, 10, 8, 4, 15                       |
| ARC006 | `"use client"` modules with no client-only feature; whole pages or layouts as Client Components     | Next.js App Router                     |
| ARC007 | Components with the same JSX structure; hooks and functions identical apart from names and literals | 12 elements, similarity 0.9; 40 tokens |

Over a limit, split by responsibility: sub-components for UI, a custom hook for state and effects that belong together, a service for business logic, a schema for validation. Never compress formatting or delete documentation to pass. When the size is justified, add an `exceptions` entry with a reason, an owner and a review date. Duplicate findings are `potential`: confirm the responsibility is really the same before merging anything.

## Next.js boundaries

Server Components by default. Put `"use client"` on the smallest interactive leaf, pass it serialisable props, and keep data access and secrets on the server (ARC002, ARC006).

## After the change

Run `stackseal audit --changed --base <ref>` (or the full audit), type checking and the relevant tests, with the user's approval for project scripts. Report the strategy you chose, the consumers you checked, and what was verified.
