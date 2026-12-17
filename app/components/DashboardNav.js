import Link from "next/link";
import { logout } from "../actions";

export default function DashboardNav({ session, links = [] }) {
  return (
    <header className="dashboardNav">
      <Link className="dashboardBrand" href="/">Hotel Nusantara</Link>
      <nav className="dashboardNavLinks">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            {link.label}
          </Link>
        ))}
        <span className="dashboardNavUser">
          {session.username} · {session.role}
        </span>
        <form action={logout}>
          <button className="dashboardLogout">Keluar</button>
        </form>
      </nav>
    </header>
  );
}
