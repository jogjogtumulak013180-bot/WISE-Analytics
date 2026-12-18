"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import type { ProjectCategory } from "../lib/supabase";
import { TOTAL_CAPABILITY_COUNT } from "../lib/waterSystems";
import { CONSTRUCTION_MANAGEMENT_TOTAL_COUNT } from "../lib/constructionManagement";
import { DEV_PLANNING_TOTAL_COUNT } from "../lib/devPlanning";
import { MUNICIPAL_INTEL_TOTAL_COUNT } from "../lib/municipalIntel";
import { EVENT_ORGANIZING_TOTAL_COUNT } from "../lib/eventOrganizing";
import { useAuth } from "./AuthGate";

type View = "Overview" | ProjectCategory;

const PRODUCT_LINKS = [
  { href: "/construction", label: "Construction", icon: "\u{1F3D7}️", accent: "#f59e0b", count: CONSTRUCTION_MANAGEMENT_TOTAL_COUNT },
  { href: "/dev-planning", label: "Dev Planning", icon: "\u{1F5FA}️", accent: "#34d399", count: DEV_PLANNING_TOTAL_COUNT },
  { href: "/municipal-intel", label: "Municipal Intel", icon: "\u{1F3DB}️", accent: "#a78bfa", count: MUNICIPAL_INTEL_TOTAL_COUNT },
  { href: "/water-systems", label: "Municipal Water Systems", icon: "\u{1F4A7}", accent: "#22d3ee", count: TOTAL_CAPABILITY_COUNT },
  { href: "/event-organizing", label: "Event Organizing", icon: "\u{1F393}", accent: "#fb7185", count: EVENT_ORGANIZING_TOTAL_COUNT },
];

interface SidebarProps {
  variant: "root" | "secondary";
  activeView?: View;
  onSelectView?: (view: View) => void;
  overviewCount?: number;
}

export default function Sidebar({ variant, activeView, onSelectView, overviewCount }: SidebarProps) {
  const pathname = usePathname();
  const { role, pillar, email, signOut } = useAuth();
  const visibleLinks = role === "admin" ? PRODUCT_LINKS : PRODUCT_LINKS.filter((p) => p.href === `/${pillar}`);
  const initials = (email?.split("@")[0] ?? "WA").slice(0, 2).toUpperCase();

  return (
    <header className="app-nav">
      <div className="app-nav__row">
        <Link href="/" className="app-nav__brand" aria-label="WISE Analytics home">
          <Image src="/icon.png" alt="" width={33} height={33} className="app-nav__logo" priority />
          <div className="app-nav__brand-copy">
            <span className="app-nav__wordmark">WISE</span>
            <span className="app-nav__product">Analytics workspace</span>
          </div>
        </Link>

        <nav className="app-nav__links" aria-label="Main navigation">
          {variant === "root" ? (
            <button
              onClick={() => onSelectView?.("Overview")}
              className="nav-pill"
              data-active={activeView === "Overview"}
              style={{ "--accent": "var(--teal-400)" } as React.CSSProperties}
            >
              <span>Overview</span>
              <span className="nav-pill__count">{overviewCount ?? 0}</span>
            </button>
          ) : (
            <Link href="/" className="nav-pill" data-active={pathname === "/"} style={{ "--accent": "var(--teal-400)" } as React.CSSProperties}>
              <span>Overview</span>
            </Link>
          )}

          {visibleLinks.map((p) => (
            <Link key={p.href} href={p.href} className="nav-pill" data-active={pathname?.startsWith(p.href) ?? false} style={{ "--accent": p.accent } as React.CSSProperties}>
              <span className="nav-pill__icon" aria-hidden="true">{p.icon}</span>
              <span>{p.label}</span>
              <span className="nav-pill__count">{p.count}</span>
            </Link>
          ))}

          {role === "admin" && (
            <Link href="/admin/users" className="nav-pill" data-active={pathname?.startsWith("/admin/users") ?? false} style={{ "--accent": "#a78bfa" } as React.CSSProperties}>
              <span className="nav-pill__icon" aria-hidden="true">👤</span>
              <span>Users</span>
            </Link>
          )}
        </nav>

        <div className="app-nav__user">
          <span className="app-nav__avatar" aria-hidden="true">{initials}</span>
          {email && <span className="app-nav__email">{email}</span>}
          <button onClick={signOut} className="app-nav__signout" type="button">Sign out</button>
        </div>
      </div>
    </header>
  );
}
