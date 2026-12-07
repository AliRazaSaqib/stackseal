import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-3 text-muted-foreground">That page does not exist.</p>
      <p className="mt-6">
        <Link href="/" className="text-primary underline">
          Back to the home page
        </Link>{" "}
        ·{" "}
        <Link href="/docs" className="text-primary underline">
          Documentation
        </Link>
      </p>
    </div>
  );
}
