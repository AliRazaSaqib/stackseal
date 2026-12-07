import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ReportViewer } from "@/components/viewer/report-viewer";

export const metadata: Metadata = {
  title: "Local report viewer",
  description:
    "Open a StackSeal JSON report in your browser: gate, category scores, findings, measurements and drift. Files are validated locally and never uploaded.",
  alternates: { canonical: "/viewer" },
};

export default function ViewerPage() {
  return (
    <>
      <PageHeader title="Local report viewer">
        Read a StackSeal report without installing anything. The file never leaves this tab: it is
        checked against the versioned report schema, and every string is shown as plain text.
      </PageHeader>
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <noscript>
          <p className="mb-6 rounded-xl border border-border bg-surface p-4">
            The viewer needs JavaScript to read local files. Without it, use{" "}
            <code>stackseal report report.json --format html</code> for a standalone HTML report.
          </p>
        </noscript>
        <ReportViewer />
      </div>
    </>
  );
}
