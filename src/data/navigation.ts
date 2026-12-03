/**
 * The primary navigation items, shared by the inline top-bar <Nav> (md and
 * up) and the bottom <MobileMenu> (below md). Deliberately small: rank,
 * not inventory.
 */
interface NavLink {
    label: string;
    href: string;
}

export const navItems: NavLink[] = [
    { label: "Work", href: "/work" },
    { label: "Projects", href: "/projects" },
    { label: "Blog", href: "/blog" },
    { label: "Shelf", href: "/books" },
    { label: "Guestbook", href: "/guestbook" },
];
