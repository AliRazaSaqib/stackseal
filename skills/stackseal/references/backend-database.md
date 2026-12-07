# Backend and database

Guidance for API routes, servers (Express, Fastify, NestJS, Next.js Route Handlers, Nuxt server routes) and data access (Prisma, Drizzle, SQL drivers, MongoDB). StackSeal checks the patterns below statically. Anything that depends on runtime data, such as authorization, rate limits or tenant isolation, needs code review and tests.

## What StackSeal checks

| Rule   | Looks for                                                                                                           | Confidence |
| ------ | ------------------------------------------------------------------------------------------------------------------- | ---------- |
| SEC008 | SQL assembled from values: template literals or `+` passed to `.query()`/`.execute()`, `$queryRawUnsafe`, `sql.raw` | potential  |
| SEC009 | `req.body`/`req.query`/`req.params` used directly as a database filter, `$where` with values                        | potential  |
| SEC010 | `express()` with no helmet and no security headers set in code                                                      | potential  |
| PRF003 | Prisma relation fields without an index (PostgreSQL, SQLite, SQL Server, CockroachDB, `relationMode = "prisma"`)    | confirmed  |
| PRV001 | Passwords, tokens, cookies, auth headers or whole request bodies passed to loggers                                  | potential  |

Run them with `stackseal audit --security`, `--performance` or `--privacy`.

## Rules to follow when writing backend code

1. **Validate at the edge.** Parse every request body, query and parameter with a schema (Zod, Valibot, class-validator) before using it. Build database filters from named, typed fields, never from the request object itself.
2. **Parameterise queries.** Use tagged templates (`prisma.$queryRaw\`…${id}\``, Drizzle `sql\`…\``), placeholders (`$1`, `?`) or the query builder. Identifiers that cannot be parameters (sort columns, table names) come from an allow-list.
3. **Authorize every handler.** Check the session and the caller's right to the specific record (`where: { id, ownerId: session.userId }`), not only that someone is signed in. StackSeal does not detect missing authorization: write a test for it.
4. **Return the minimum.** Select explicit fields. Never return password hashes, tokens or internal IDs you do not need.
5. **Index what you join and filter on.** Add `@@index` for foreign keys on databases that do not create them automatically, and for columns used in `where` and `orderBy` on large tables.
6. **Migrations are reviewed code.** Check generated SQL, avoid destructive changes without a backfill, and keep `prisma migrate deploy` (not `migrate dev`) in production.
7. **Errors.** Return generic messages to clients and log details on the server, without secrets (see [observability](observability.md)).
8. **Headers and limits.** Use helmet or set headers at the proxy, limit body size, and rate-limit authentication endpoints.

## Reading findings

- SEC008 and SEC009 are potential: StackSeal cannot see where an interpolated value comes from. A constant or a value from an allow-list is fine: document that with an exception (`rule`, `path`, `reason`, `owner`, `expires`).
- SEC010 cannot see headers set by a proxy or platform. If your proxy sets them, confirm with `stackseal audit --url <preview>` (SEC007) and record an exception.
