# Deployment

Only the optional website needs hosting. The CLI and the skill run on developers' machines and in their CI. **Nothing has been deployed or published.** Each step below needs the maintainer's explicit approval.

## Website (`apps/web`)

The site is a static export: `pnpm --filter @stackseal/web build` writes plain files to `apps/web/out/`. There is no server, database, API or environment secret.

### Vercel

1. Create a Vercel project from the repository with **Root Directory** `apps/web`. Keep "Include files outside the root directory in the Build Step" enabled (the default): the build reads `packages/` and `docs/`. `apps/web/vercel.json` sets everything else: the Next.js framework preset, the install and build commands, `outputDirectory: ".next"`, clean URLs and the security headers. These override the dashboard's settings.

   Vercel's Next.js builder reads Next's build manifests from the output directory and detects the static export (`output: "export"`) itself, then serves `out/`. If the output directory is `out` (in `vercel.json` or in the dashboard), the build fails with "routes-manifest.json couldn't be found". That is why `vercel.json` pins `.next`: it wins over a dashboard override. Setting the framework to `null` does not help, because Vercel still picks the Next.js builder from the `next` dependency. Checked with `vercel build` 68.7.0 on 2026-12-08, including with the dashboard override set to `out`: the build output has only static files, the `headers` from `vercel.json` apply to every path, and `/page.html` redirects to `/page`.

2. Set `NEXT_PUBLIC_SITE_URL` to the production origin (for example `https://stackseal.example`) so canonical URLs, the sitemap and Open Graph tags point at the right domain. Without it, Vercel builds use `VERCEL_PROJECT_PRODUCTION_URL`, and local builds use `http://localhost:3000`.
3. Deploy a preview, then verify it **before** promoting it:

   ```bash
   pnpm build:cli
   node packages/cli/dist/index.mjs audit --root apps/web --url https://<preview-host> --allow-remote --browser --lighthouse
   ```

4. Check the free-tier terms for your use (Vercel's Hobby plan is for non-commercial use) and the domain's DNS before promoting.

### Any other static host

Upload `apps/web/out/` and configure the same response headers as `apps/web/vercel.json`. Serve `opengraph-image` as `image/png`, and serve `*.html` for extension-less paths (or enable your host's clean-URL option).

### Local preview with production headers

```bash
pnpm build
pnpm --filter @stackseal/web start          # http://127.0.0.1:4400, headers from vercel.json
node packages/cli/dist/index.mjs audit --root apps/web --url http://127.0.0.1:4400 --browser --lighthouse
```

### Rollback

Promote the previous deployment in the Vercel dashboard (or re-upload the previous `out/`). The site keeps no state, so a rollback cannot lose data.

## CLI (npm) and skill

See the [release checklist](release-checklist.md). npm publication uses trusted publishing from CI after approval. The skill is distributed through the GitHub repository (plugin marketplace and copy-install); nothing is pushed to a registry automatically.
