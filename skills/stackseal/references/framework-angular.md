# Angular

Confirm the version first (`stackseal detect`). Standalone components are the default from v19; signals and the built-in control flow (`@if`, `@for`) are stable in current versions. Check the release notes for zoneless status in the installed major.

- **Components:** standalone, `ChangeDetectionStrategy.OnPush`, `input()`/`output()`/`model()` signal APIs, the built-in control flow, small presentational components with smart containers at the route level.
- **State:** `signal`, `computed` and `linkedSignal` for local and shared state; services with `inject()` for shared state; RxJS for event streams and HTTP composition (`toSignal` at the edge). Avoid a global store unless the complexity demands one.
- **DI:** `providedIn: 'root'` for app-wide services; route-level `providers` for feature scope; functional `CanActivateFn` guards (UX only) and functional `HttpInterceptorFn` for auth headers.
- **Routing:** `provideRouter` with lazy `loadComponent`/`loadChildren` per feature.
- **Security:** Angular escapes interpolation and sanitises `[innerHTML]` by default. `bypassSecurityTrust*` disables that (SEC001), so justify every use. Never build templates from user input. Use `HttpClient` XSRF support with cookie sessions.
- **SSR and SEO:** `@angular/ssr` with hydration, or prerendering, for public routes; the `Title` and `Meta` services per route; `src/index.html` holds the baseline title, description and `lang` (SEO001, ACC002).
- **Styling:** global tokens in `src/styles.css` (listed in `angular.json`); component styles consume `var(--token)`; no inline `style="color: …"` (DSN003).
- **Testing:** the builder the CLI generated (Vitest in recent versions; Karma or Jasmine in older ones) for units; Playwright for flows.
