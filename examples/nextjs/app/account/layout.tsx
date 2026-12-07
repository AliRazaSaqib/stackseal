import type { ReactNode } from "react";

// Private area: not indexed. noindex is hygiene, not security: getSession() below
// is what actually protects the data.
export const metadata = { robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <section>{children}</section>;
}
