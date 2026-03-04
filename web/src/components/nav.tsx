"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Capture" },
  { href: "/notes", label: "Notes" },
  { href: "/projects", label: "Projects" },
  { href: "/categories", label: "Categories" },
  { href: "/activity", label: "Activity" },
  { href: "/search", label: "Search" },
];

export default function Nav({ userEmail }: { userEmail: string | null }) {
  const pathname = usePathname();

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
        <span className="font-semibold tracking-tight text-zinc-900">Sieve</span>

        <nav className="flex items-center gap-1">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                pathname === link.href
                  ? "bg-zinc-100 font-medium text-zinc-900"
                  : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-700"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {userEmail && (
          <span className="ml-auto text-xs text-zinc-400 truncate max-w-[200px]">{userEmail}</span>
        )}
      </div>
    </header>
  );
}
