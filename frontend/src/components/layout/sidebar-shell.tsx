"use client";

/** Shared desktop and phone navigation chrome. Organization selection and search
 * stay above the scrollable destinations; notifications and account stay below. */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDesignPreview } from "@/hooks/use-design-preview";
import { SIDEBAR_NAV_LINK } from "@/components/ui/control-styles";
import { ROUTES } from "@/lib/constants";
import { settingsIsActive } from "@/lib/nav-sections";
import { Settings, SquarePen } from "lucide-react";
import { useTranslations } from "next-intl";
import { useContext, useRef, type ReactNode } from "react";

import { SidebarDesktopOffer, SidebarPromotions } from "./sidebar-promotions";
import { ConsolePromotionsContext } from "@/components/settings/console-experience-provider";
import { ConsoleVersion } from "@/components/layout/console-version";

import { NotificationBell } from "@/components/layout/notification-bell";
import { SidebarUser } from "@/components/layout/sidebar-user";
import { OrganizationSwitcher } from "@/components/layout/organization-switcher";
import { buttonVariants } from "@/components/ui/button";
import { SCROLL_FADE_Y, useScrollFade } from "@/components/ui/scroll-fade";
import { cn } from "@/lib/utils";
import { ConsoleNavigationDialog } from "@/components/settings/console-navigation-dialog";

export function SidebarShell({
  children,
  collapsed = false,
  onNavigate,
  drawer = false,
}: {
  children: ReactNode;
  collapsed?: boolean;
  onNavigate?: () => void;
  /** The phone slide-over, whose top bar already carries the bell. */
  drawer?: boolean;
}) {
  const t = useTranslations("workspaceHome");
  const nav = useTranslations("nav");
  const preview = useDesignPreview();
  const compactNewChat = collapsed || preview;
  const pathname = usePathname();
  // Groups opened past the column's height scroll under the footer; the fade
  // says so instead of half an icon peeking out above it.
  const destinations = useRef<HTMLDivElement>(null);
  useScrollFade(destinations, "y");
  const promotions = useContext(ConsolePromotionsContext);
  return (
    <>
      <div data-workspace-toolbar className="contents">
        <div
          className={cn(
            "min-w-0 shrink-0 pt-1",
            collapsed ? "flex justify-center px-1 pb-2" : "px-3",
          )}
        >
          <OrganizationSwitcher collapsed={collapsed} onNavigate={onNavigate} />
        </div>
        <div className={cn("flex shrink-0 py-3", collapsed ? "justify-center px-1" : "px-3")}>
          <Link
            href="/chat?new=workspace"
            onClick={onNavigate}
            aria-label={compactNewChat ? t("newChat") : undefined}
            title={compactNewChat ? t("newChat") : undefined}
            className={cn(
              buttonVariants({ variant: "secondary" }),
              compactNewChat ? "size-10 p-0" : "w-full justify-start gap-2.5 px-3",
            )}
            data-tour="chat-start"
          >
            <SquarePen className="size-[18px]" strokeWidth={1.75} aria-hidden />
            {!compactNewChat && t("newChat")}
          </Link>
        </div>
      </div>
      <div
        ref={destinations}
        className={cn(
          "flex min-h-0 flex-1 scrollbar-thin flex-col overflow-y-auto overscroll-contain",
          SCROLL_FADE_Y,
        )}
      >
        {children}
        {/* On a phone the footer already holds the account; a setup card pinned
            above it too left the destinations a few rows, cut off under a
            heading, so in the drawer the card scrolls after them. */}
        {!preview && drawer && promotions && (
          <SidebarPromotions promotions={promotions} onNavigate={onNavigate} />
        )}
      </div>

      {!preview && !drawer && promotions && (
        <SidebarPromotions promotions={promotions} collapsed={collapsed} onNavigate={onNavigate} />
      )}
      <div
        data-sidebar-footer
        className={cn(
          "flex shrink-0 flex-col gap-1 py-2",
          collapsed ? "items-center px-1" : "px-3",
        )}
      >
        {/* The language and the theme used to be
            here too, which filed "set this once" beside "find something" under
            four unlabelled glyphs; they are named rows in the account menu
            below now. */}
        {preview && (
          <Link
            href={ROUTES.SETTINGS}
            onClick={onNavigate}
            aria-current={settingsIsActive(pathname) ? "page" : undefined}
            aria-label={collapsed ? nav("settings") : undefined}
            title={collapsed ? nav("settings") : undefined}
            className={cn(SIDEBAR_NAV_LINK, collapsed ? "w-9 justify-center" : "gap-2.5 px-2.5")}
          >
            <Settings className="size-[18px]" strokeWidth={1.75} aria-hidden />
            {!collapsed && nav("settings")}
          </Link>
        )}
        <div className={cn("flex items-center gap-0.5", collapsed && "flex-col")}>
          {!drawer && <NotificationBell variant="icon" />}
          {!preview && <ConsoleNavigationDialog compact sidebar />}
          {promotions && <SidebarDesktopOffer promotions={promotions} />}
          <ConsoleVersion collapsed={collapsed} />
        </div>
        <SidebarUser compact={collapsed} preview={preview} />
      </div>
    </>
  );
}
