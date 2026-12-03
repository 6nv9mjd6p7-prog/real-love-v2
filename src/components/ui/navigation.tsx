import Link from "next/link";

export type PrimaryDestination = "discover" | "chats" | "profile";

const destinations: ReadonlyArray<{ key: PrimaryDestination; label: string; href: string }> = [
  { key: "discover", label: "Discover", href: "/discover" },
  { key: "chats", label: "Chats", href: "/chats" },
  { key: "profile", label: "Profile", href: "/profile" },
];

export function PrimaryNavigation({ active }: { active?: PrimaryDestination }) {
  return (
    <nav className="rl-nav" aria-label="Primary navigation">
      {destinations.map(destination => (
        <Link key={destination.key} href={destination.href} className="rl-nav__link"
          aria-current={active === destination.key ? "page" : undefined}>
          {destination.label}
        </Link>
      ))}
    </nav>
  );
}
