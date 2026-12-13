"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect } from "react";
import {
  History,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Upload,
  type LucideIcon,
} from "lucide-react";
import {
  selectIsSidebarCollapsed,
  selectToggleSidebar,
  useWorkspaceStore,
} from "@/store/workspace.store";
import { usePreferencesStore } from "@/store/preferences.store";
import { AccountMenu } from "@/components/navigation/account-menu";
import { HelpButton, HelpMenu } from "@/features/onboarding/components/help-menu";
import { useOnboardingStore } from "@/features/onboarding/store/onboarding.store";

interface NavItem {
  href: "/convert" | "/history" | "/settings";
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: "/convert", label: "Convert", icon: Upload },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

function NavLinks({ activeHref, isCollapsed }: { activeHref: string | null; isCollapsed: boolean }) {
  return NAV_ITEMS.map(({ href, label, icon: Icon }) => {
    const isActive = href === activeHref;
    return (
      <Link
        key={href}
        href={href}
        data-tour={`nav-${label.toLowerCase()}`}
        aria-current={isActive ? "page" : undefined}
        title={label}
        className={`flex h-9 items-center gap-3 rounded-vf-sm px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent ${
          isActive
            ? "bg-vf-accent-soft font-medium text-vf-accent"
            : "text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text"
        }`}
      >
        <Icon aria-hidden className="size-4 shrink-0" />
        <span className={isCollapsed ? "sr-only" : "sr-only md:not-sr-only"}>{label}</span>
      </Link>
    );
  });
}

function ActiveNavLinks({ isCollapsed }: { isCollapsed: boolean }) {
  const pathname = usePathname();
  const active = NAV_ITEMS.find(
    ({ href }) => pathname === href || pathname.startsWith(`${href}/`),
  );
  return <NavLinks activeHref={active?.href ?? null} isCollapsed={isCollapsed} />;
}

export function WorkspaceSidebar() {
  const isCollapsed = useWorkspaceStore(selectIsSidebarCollapsed);
  const toggleSidebar = useWorkspaceStore(selectToggleSidebar);

  // Load persisted preferences after mount (see `skipHydration` in these
  // stores). The sidebar is on every workspace page, so this runs once for all.
  useEffect(() => {
    void useWorkspaceStore.persist.rehydrate();
    void usePreferencesStore.persist.rehydrate();
    void useOnboardingStore.persist.rehydrate();
  }, []);

  const ToggleIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = isCollapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <aside
      className={`flex shrink-0 flex-col border-r border-vf-border bg-vf-surface ${
        isCollapsed ? "w-14" : "w-14 md:w-52"
      }`}
    >
      <div className="flex h-12 items-center border-b border-vf-border px-4">
        <Link
          href="/"
          className="rounded-vf-sm text-sm font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          <span className={isCollapsed ? "" : "md:hidden"}>VF</span>
          {!isCollapsed && <span className="hidden md:inline">VectorForge</span>}
        </Link>
      </div>

      <nav aria-label="Workspace" data-tour="nav" className="flex flex-1 flex-col gap-1 p-2">
        {/* The pathname is request data on dynamic routes (e.g. /editor/[jobId]),
            so the static shell renders the links without an active state. */}
        <Suspense fallback={<NavLinks activeHref={null} isCollapsed={isCollapsed} />}>
          <ActiveNavLinks isCollapsed={isCollapsed} />
        </Suspense>
      </nav>

      <div className="border-t border-vf-border p-2">
        {/* Reads the pathname to offer the tours for the current page. */}
        <Suspense fallback={<HelpButton isCollapsed={isCollapsed} />}>
          <HelpMenu isCollapsed={isCollapsed} />
        </Suspense>
      </div>
      <div className="border-t border-vf-border py-1">
        <AccountMenu isCollapsed={isCollapsed} />
      </div>
      <div className="hidden border-t border-vf-border p-2 md:block">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="flex h-9 w-full items-center gap-3 rounded-vf-sm px-2.5 text-sm text-vf-text-secondary transition-colors hover:bg-vf-surface-muted hover:text-vf-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent"
        >
          <ToggleIcon aria-hidden className="size-4 shrink-0" />
          {!isCollapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
