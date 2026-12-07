import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

export const metadata = { title: "Account" };

export default async function Account() {
  const session = await getSession();
  if (!session) redirect("/");
  return <h1>Signed in as {session.user}</h1>;
}
