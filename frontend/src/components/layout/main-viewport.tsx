"use client";

import { useRef, type ReactNode } from "react";
import { useConsoleTitle } from "@/hooks/use-console-title";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { FolderClosed, Settings } from "lucide-react";
import { SidebarSearch } from "@/components/layout/sidebar-search";
import { stripLocale } from "@/lib/active-route";
import { navSectionFor } from "@/lib/nav-sections";
import { cn } from "@/lib/utils";

/** The frame owns page insets; chat uses its own draggable header and full area. */
export function MainViewport({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  useConsoleTitle(main);
  const pathname = stripLocale(usePathname());
  const chat = pathname === "/chat";
  const settings = /^\/(?:settings|admin)(?:\/|$)|^\/orgs\/[^/]+\//.test(pathname);
  return (
    <div
      data-console-viewport
      className="bg-background border-border relative flex min-h-0 min-w-0 flex-1 flex-col md:my-2 md:me-2 md:rounded-2xl md:border"
    >
      {!chat && <WorkspaceBar pathname={pathname} />}
      {chat && <div aria-hidden className="chat-window-drag-region" data-tauri-drag-region />}
      {!chat && <div aria-hidden className="window-drag-strip" data-tauri-drag-region />}
      <main
        ref={main}
        id="main"
        tabIndex={-1}
        className={cn(
          "relative flex min-h-0 flex-1 flex-col overflow-auto rounded-[inherit]",
          chat
            ? "p-0"
            : "px-3 pt-(--page-inset-top) [--page-inset-top:0.5rem] sm:px-(--page-gutter) sm:[--page-inset-top:1.25rem]",
          settings ? "[--page-gutter:1rem]" : "[--page-gutter:1.5rem]",
        )}
      >
        {children}
      </main>
    </div>
  );
}

/** The preview's desktop title bar shares the sidebar's command palette and route catalog. */
function WorkspaceBar({ pathname }: { pathname: string }) {
  const t = useTranslations("nav");
  const section = navSectionFor(pathname);
  const settings = pathname === "/settings" || pathname.startsWith("/settings/");
  const label = section ? t(section.item.labelKey) : t(settings ? "settings" : "workspace");
  const Icon = section?.item.icon ?? (settings ? Settings : FolderClosed);
  return (
    <div className="console-workspace-bar hidden" data-tauri-drag-region="deep">
      <div data-workspace-location data-tauri-drag-region="deep">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
      </div>
      <SidebarSearch expanded />
    </div>
  );
}
