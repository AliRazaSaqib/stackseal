import { formatCount } from "@/lib/format";

export const metadata = { title: "Home", alternates: { canonical: "/" } };

export default function Home() {
  return (
    <main>
      <h1>StackSeal Next.js example</h1>
      <p className="muted">{formatCount(1200)} checks, rendered on the server.</p>
    </main>
  );
}
