import Image from "next/image";
import { formatTitle } from "@/lib/format";

export const metadata = { title: "Home" };

export default function Home() {
  return (
    <main className="bg-surface text-fg">
      <h1>{formatTitle("home")}</h1>
      <Image src="/hero.png" alt="" width={10} height={10} />
      <svg fill="currentColor" aria-hidden="true" />
    </main>
  );
}
