import type { Metadata } from "next";
import { ReportViewer } from "@/components/viewer/report-viewer";

export const metadata: Metadata = {
  title: "Local report viewer",
  description:
    "Open a StackSeal JSON report in your browser: gate, category scores, findings, measurements and drift. Files are validated locally and never uploaded.",
  alternates: { canonical: "/viewer" },
};

export default function ViewerPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <h1 className="text-3xl font-bold tracking-tight">Local report viewer</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Read a StackSeal report without installing anything. The file never leaves this tab: it is
        checked against the versioned report schema, and every string in it is displayed as plain
        text.
      </p>
      <noscript>
        <p className="mt-6 rounded-lg border border-border p-4">
          The viewer needs JavaScript to read local files. Without it, use{" "}
          <code>stackseal report report.json --format html</code> for a standalone HTML report.
        </p>
      </noscript>
      <div className="mt-10">
        <ReportViewer />
      </div>
    </div>
  );
}
