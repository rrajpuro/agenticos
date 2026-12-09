"use client";

import { glideOrJump } from "@/lib/motion";
import { stripLocale } from "@/lib/active-route";
import { ROUTES } from "@/lib/constants";
import { scrollWithin } from "@/lib/scroll-within";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

import { PageHeader } from "@/components/dashboard/page-header";
import { PageTabs } from "@/components/dashboard/page-tabs";

import { SETTINGS_TABS } from "./settings-tabs";
import { useTranslations } from "next-intl";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("pages.settings");
  const nav = useTranslations("nav");
  const pathname = usePathname();
  const index = stripLocale(pathname) === ROUTES.SETTINGS;
  const start = useRef<HTMLDivElement>(null);
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    if (start.current) scrollWithin(start.current, "start", glideOrJump());
  }, [pathname]);
  return (
    <div ref={start} className="flex min-h-0 flex-1 scroll-mt-16 flex-col space-y-4 lg:scroll-mt-6">
      <PageHeader
        title={index ? nav("settings") : t("settings")}
        help={index ? undefined : t("help")}
        breadcrumbs={
          index
            ? undefined
            : [{ label: nav("settings"), href: ROUTES.SETTINGS }, { label: t("settings") }]
        }
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-5">
        {!index && (
          <div data-tour="settings-tabs">
            <PageTabs tabs={SETTINGS_TABS} overflow="compact" ariaLabel={t("settings")} />
          </div>
        )}
        <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}
