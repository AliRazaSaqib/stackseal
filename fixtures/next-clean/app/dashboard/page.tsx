import type { Session } from "@/lib/types";
export const metadata = { title: "Dashboard" };
export default function Dashboard(_: { session?: Session }) {
  return <p>Private</p>;
}
