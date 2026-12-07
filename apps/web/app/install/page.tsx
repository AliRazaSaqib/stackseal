import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Install",
  description:
    "Install the StackSeal CLI from source, add the Agent Skill to Claude Code or another Agent Skills host, and run StackSeal in GitHub Actions.",
  alternates: { canonical: "/install" },
};

export default function InstallPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14">
      <h1 className="text-3xl font-bold tracking-tight">Install StackSeal</h1>
      <p className="mt-3 text-muted-foreground">
        StackSeal is a pre-release (v{site.version}) and is <strong>not yet published</strong> to
        npm or a skills registry. Until it is, install it from the repository. You need Node.js
        22.12 or later and pnpm 11.
      </p>

      <h2 className="mt-10 text-xl font-semibold">1. The CLI</h2>
      <CodeBlock className="mt-4" label="From source">{`git clone ${site.repo}.git
cd stackseal
pnpm install
pnpm build
node packages/cli/dist/index.mjs audit --root /path/to/your/app`}</CodeBlock>
      <p className="mt-3 text-sm text-muted-foreground">
        After publication the same commands become{" "}
        <code className="font-mono">npx stackseal audit</code> or{" "}
        <code className="font-mono">npm i -D stackseal</code>.
      </p>

      <h2 className="mt-10 text-xl font-semibold">2. Optional: rendered checks</h2>
      <p className="mt-3 text-muted-foreground">
        Static checks need nothing else. For checks against a running app, install the optional
        peers next to StackSeal and start your app yourself:
      </p>
      <CodeBlock
        className="mt-4"
        label="Optional peers"
      >{`npm i -D playwright-core axe-core lighthouse
npx playwright-core install chromium
stackseal audit --url http://localhost:3000 --browser --lighthouse`}</CodeBlock>

      <h2 className="mt-10 text-xl font-semibold">3. The Agent Skill</h2>
      <CodeBlock
        className="mt-4"
        label="Claude Code"
      >{`cp -R skills/stackseal ~/.claude/skills/stackseal   # all your projects
cp -R skills/stackseal .claude/skills/stackseal     # one project`}</CodeBlock>
      <p className="mt-3 text-sm text-muted-foreground">
        The repository is also a Claude Code plugin marketplace. Once it is public, run{" "}
        <code className="font-mono">/plugin marketplace add AliRazaSaqib/stackseal</code> and then{" "}
        <code className="font-mono">/plugin install stackseal@stackseal</code>. To uninstall, delete
        the folder or run <code className="font-mono">/plugin uninstall stackseal</code>. Without
        the CLI, the skill works in a clearly labelled instruction-only mode.
      </p>

      <h2 className="mt-10 text-xl font-semibold">4. CI</h2>
      <CodeBlock className="mt-4" label=".github/workflows/stackseal.yml (excerpt)">{`permissions:
  contents: read
steps:
  - uses: actions/checkout@<pinned-sha>
  - run: npx --no-install stackseal gate --format sarif --output stackseal.sarif`}</CodeBlock>
      <p className="mt-3 text-sm text-muted-foreground">
        Exit codes: 0 ready, 2 usage error, 10 blocked, 11 incomplete, 12 warnings with
        --fail-on-warnings, 13 new findings with drift --fail-on-new. See the{" "}
        <Link className="text-primary underline" href="/docs/cli">
          CLI reference
        </Link>
        .
      </p>
    </div>
  );
}
