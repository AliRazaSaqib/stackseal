"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { nav } from "@/lib/site";
import { cn } from "@/lib/utils";

/** Main navigation with aria-current on the active section. */
export function NavLinks({
  className,
  itemClassName,
}: {
  className?: string;
  itemClassName?: string;
}) {
  const pathname = usePathname();
  return (
    <ul className={className}>
      {nav.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              // Close the mobile disclosure menu after navigating.
              onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
              className={cn(
                "block rounded-lg px-3 py-1.5 text-muted-foreground transition-colors duration-150 hover:text-foreground aria-[current=page]:text-foreground",
                itemClassName,
              )}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
