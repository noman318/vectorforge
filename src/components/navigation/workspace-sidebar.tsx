"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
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

export function WorkspaceSidebar() {
  const pathname = usePathname();
  const isCollapsed = useWorkspaceStore(selectIsSidebarCollapsed);
  const toggleSidebar = useWorkspaceStore(selectToggleSidebar);

  // Load the persisted preference after mount (see `skipHydration` in the store).
  useEffect(() => {
    void useWorkspaceStore.persist.rehydrate();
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

      <nav aria-label="Workspace" className="flex flex-1 flex-col gap-1 p-2">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              title={label}
              className={`flex h-9 items-center gap-3 rounded-vf-sm px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent ${
                isActive
                  ? "bg-vf-accent-soft font-medium text-vf-accent"
                  : "text-vf-text-secondary hover:bg-vf-surface-muted hover:text-vf-text"
              }`}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              <span className={isCollapsed ? "sr-only" : "sr-only md:not-sr-only"}>
                {label}
              </span>
            </Link>
          );
        })}
      </nav>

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
