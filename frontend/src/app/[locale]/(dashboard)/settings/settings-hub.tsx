"use client";

import Link from "next/link";
import { ChevronRight, ShieldCheck, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import type { PageTab } from "@/components/dashboard/page-tabs";
import { useConsolePresentation } from "@/components/settings/console-experience-provider";
import { ErrorState } from "@/components/states/error-state";
import { SearchInput } from "@/components/ui/list-controls";
import { usePermissions } from "@/hooks/use-permissions";
import { useShell } from "@/hooks/use-shell";
import { useUrlState } from "@/hooks/use-url-state";
import { ROUTES } from "@/lib/constants";
import { isDesktopShell } from "@/lib/desktop/shell";
import { CONFIGURATION_GROUPS, presentedNavigation } from "@/lib/nav-sections";
import { useOrgStore } from "@/stores";

import { ADMIN_TABS } from "../admin/admin-tabs";
import { SETTINGS_TABS } from "./settings-tabs";

export function SettingsHub() {
  const t = useTranslations("pages.settings");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const admin = useTranslations("pages.admin");
  const locale = useLocale();
  const [query, setQuery] = useUrlState("q");
  const term = (query ?? "").trim().toLocaleLowerCase(locale);
  const permissions = usePermissions();
  const presentation = useConsolePresentation();
  const desktop = isDesktopShell(useShell());
  const orgId = useOrgStore((state) => state.activeOrgId);
  // Personal sidebar choices only shorten the rail. The organization still
  // determines which destinations it offers in this directory.
  const offered =
    presentation.navigation === null
      ? null
      : [...presentation.navigation, ...(presentation.hiddenNavigation ?? [])];
  const sections: { title: string; items: readonly PageTab[] }[] = [];
  for (const group of presentedNavigation(CONFIGURATION_GROUPS, offered)) {
    if (group.adminOnly) {
      if (permissions.isAppAdmin)
        sections.push({ title: admin("workspaceAdministration"), items: ADMIN_TABS });
      continue;
    }
    const items: PageTab[] = group.items.filter(
      (item) => !item.permission || permissions.can(item.permission),
    );
    if (group.switcherOnly && orgId)
      items.unshift(
        { labelKey: "members", href: ROUTES.ORG_MEMBERS(orgId), icon: Users },
        { labelKey: "roles", href: ROUTES.ORG_ROLES(orgId), icon: ShieldCheck },
      );
    const title =
      group.labelKey === "build"
        ? t("agentWorkflowSetup")
        : group.labelKey === "knowledge"
          ? t("knowledgeAndData")
          : nav(group.labelKey!);
    sections.push({ title, items });
  }
  sections.push({
    title: t("settings"),
    items: SETTINGS_TABS.filter((tab) => desktop || !tab.shellOnly),
  });
  const matches = (label: string) => label.toLocaleLowerCase(locale).includes(term);
  const results = sections
    .map((group) => ({
      ...group,
      items: matches(group.title)
        ? group.items
        : group.items.filter((item) => matches(nav(item.labelKey))),
    }))
    .filter((group) => group.items.length > 0);
  const failed = presentation.problem || permissions.error;
  return (
    <div className="space-y-5">
      <SearchInput
        value={query ?? ""}
        onChange={(value) => setQuery(value || null)}
        placeholder={t("searchSettings")}
        className="sm:w-full sm:max-w-md"
      />
      {failed && (
        <ErrorState
          description={t("workspaceSettingsUnavailable")}
          cta={{
            label: common("retry"),
            onClick: () => {
              if (presentation.problem) presentation.retry();
              if (permissions.error) void permissions.refetch();
            },
          }}
        />
      )}
      {results.length > 0 ? (
        <div className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {results.map((group) => (
            <section
              key={group.title}
              aria-label={group.title}
              className="border-border bg-card min-w-0 overflow-hidden rounded-xl border"
            >
              <h2 className="border-border bg-muted/30 border-b px-4 py-3 text-sm font-semibold">
                {group.title}
              </h2>
              <ul className="divide-border/60 divide-y">
                {group.items.map(({ href, labelKey, icon: Icon, tour }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      data-tour={tour}
                      className="hover:bg-accent focus-visible:bg-accent focus-visible:outline-ring flex min-h-11 items-center gap-3 px-4 py-2 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2"
                    >
                      {Icon && (
                        <Icon aria-hidden className="text-muted-foreground size-4 shrink-0" />
                      )}
                      <span>{nav(labelKey)}</span>
                      <ChevronRight
                        aria-hidden
                        className="text-muted-foreground/70 ml-auto size-3.5 shrink-0"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        !failed && (
          <p role="status" className="text-muted-foreground py-3 text-sm">
            {presentation.pending || permissions.isLoading
              ? common("loading")
              : t("noMatchingSettings")}
          </p>
        )
      )}
    </div>
  );
}
