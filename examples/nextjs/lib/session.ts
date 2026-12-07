import "server-only";
import { cookies } from "next/headers";

/** Placeholder: replace with your auth library's session lookup. Server-only by construction. */
export async function getSession(): Promise<{ user: string } | null> {
  const token = (await cookies()).get("session")?.value;
  return token ? { user: "example" } : null;
}
