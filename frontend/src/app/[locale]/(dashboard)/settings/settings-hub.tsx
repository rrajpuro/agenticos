"use client";

import Link from "next/link";
import { useContext } from "react";
import { ChevronRight, Inbox, Play, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import type { PageTab } from "@/components/dashboard/page-tabs";
import { SidebarPromotions } from "@/components/layout/sidebar-promotions";
import { useDesignPreview } from "@/hooks/use-design-preview";
import { ROUTES } from "@/lib/constants";
import {
  ConsolePromotionsContext,
  useConsolePresentation,
} from "@/components/settings/console-experience-provider";
import { ErrorState } from "@/components/states/error-state";
import { SearchInput } from "@/components/ui/list-controls";
import { usePermissions } from "@/hooks/use-permissions";
import { useShell } from "@/hooks/use-shell";
import { useUrlState } from "@/hooks/use-url-state";
import { useOrganizationSettingsNavigation } from "@/hooks/use-organization-settings-navigation";
import { isAppAdmin } from "@/lib/utils";
import { isDesktopShell } from "@/lib/desktop/shell";
import { CONFIGURATION_GROUPS, presentedNavigation } from "@/lib/nav-sections";
import { useAuthStore } from "@/stores";
import { useTenantId } from "@/hooks/use-organizations";
import { Perm } from "@/types/permissions";

import { ADMIN_TABS } from "../admin/admin-tabs";
import { SETTINGS_TABS } from "./settings-tabs";
import styles from "./settings-hub.module.css";

// The task page is offered whenever its corresponding catalog is available.
const TASK_LINKS: Record<string, Pick<PageTab, "href" | "icon">> = {
  [ROUTES.WORKFLOWS]: { href: ROUTES.WORKFLOW_LAUNCH, icon: Play },
  [ROUTES.RAG]: { href: ROUTES.KNOWLEDGE_SEARCH, icon: Search },
};

export function SettingsHub() {
  const labels = useTranslations();
  const t = useTranslations("pages.settings");
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const admin = useTranslations("pages.admin");
  const inbox = useTranslations("inbox");
  const operations = useTranslations("operations");
  const preview = useDesignPreview();
  const promotions = useContext(ConsolePromotionsContext);
  const locale = useLocale();
  const [query, setQuery] = useUrlState("q");
  const term = (query ?? "").trim().toLocaleLowerCase(locale);
  const permissions = usePermissions();
  const presentation = useConsolePresentation();
  const desktop = isDesktopShell(useShell());
  const orgId = useTenantId();
  const deploymentAdmin = useAuthStore((state) => isAppAdmin(state.user));
  const organization = useOrganizationSettingsNavigation(orgId);
  // Personal sidebar choices only shorten the rail. The organization still
  // determines which destinations it offers in this directory.
  const offered =
    presentation.navigation === null
      ? null
      : [...presentation.navigation, ...(presentation.hiddenNavigation ?? [])];
  const sections: { title: string; items: readonly PageTab[] }[] = [];
  for (const group of presentedNavigation(CONFIGURATION_GROUPS, offered)) {
    if (group.adminOnly) {
      if (deploymentAdmin)
        sections.push({ title: admin("workspaceAdministration"), items: ADMIN_TABS });
      continue;
    }
    const items: PageTab[] = group.items
      .filter(
        (item) =>
          (preview || item.href !== ROUTES.DOCUMENTS) &&
          (!item.permission || permissions.can(item.permission)),
      )
      .flatMap<PageTab>((item) => {
        const task = preview && TASK_LINKS[item.href];
        return task ? [item, { ...task, labelKey: item.labelKey }] : [item];
      });
    if (group.switcherOnly && orgId) {
      // The standalone groups page already indexes the same workspace departments.
      items.unshift(...organization.tabs.filter((tab) => tab.labelKey !== "groups"));
    }
    const title =
      group.labelKey === "build"
        ? t("agentWorkflowSetup")
        : group.labelKey === "knowledge"
          ? t("knowledgeAndData")
          : nav(group.labelKey ?? "workspace");
    sections.push({ title, items });
  }
  sections.push({
    title: t("settings"),
    items: [
      ...SETTINGS_TABS.filter((tab) => desktop || !tab.shellOnly),
      ...(preview
        ? [{ labelKey: "inbox", href: ROUTES.SETTINGS_INBOX_PREFERENCES, icon: Inbox }]
        : []),
    ],
  });
  const modelTerms = [
    labels("chat.modelPicker.allModels"),
    labels("start.modelSetup.changeProvider"),
    labels("pages.admin.serviceModelAccessDetail"),
  ];
  const searchTerms: Record<string, string[]> = {
    agents: modelTerms,
    aiAndServices: modelTerms,
    profile: modelTerms,
    mcpServers: [labels("pages.agents.mcpServers")],
  };
  const taskLabels: Record<string, string> = {
    [ROUTES.SETTINGS_INBOX_PREFERENCES]: inbox("preferences"),
    [ROUTES.KNOWLEDGE_SEARCH]: operations("searchKnowledge"),
    [ROUTES.WORKFLOW_LAUNCH]: permissions.can(Perm.workflowsRun)
      ? operations("runWorkflows")
      : operations("workflows"),
  };
  const taskAliases: Record<string, string> = {
    [ROUTES.DOCUMENTS]: operations("documentsShort"),
    [ROUTES.WORKFLOW_LAUNCH]: operations("workflows"),
  };
  const entryLabel = (tab: Pick<PageTab, "labelKey" | "href">) =>
    taskLabels[tab.href] ?? nav(tab.labelKey);
  const matches = (label: string) => label.toLocaleLowerCase(locale).includes(term);
  const results = sections
    .map((group) => ({
      ...group,
      items: matches(group.title)
        ? group.items
        : group.items.filter(
            (item) =>
              matches(entryLabel(item)) ||
              matches(taskAliases[item.href] ?? "") ||
              searchTerms[item.labelKey]?.some(matches),
          ),
    }))
    .filter((group) => group.items.length > 0);
  const failed = presentation.problem || permissions.error;
  const search = (
    <SearchInput
      value={query ?? ""}
      onChange={(value) => setQuery(value || null)}
      placeholder={t("searchSettings")}
      className="sm:w-full sm:max-w-md"
    />
  );
  return (
    <div className={preview ? styles.directory : "space-y-5"}>
      {preview ? (
        <div className={styles.toolbar}>
          {search}
          {promotions && <SidebarPromotions promotions={promotions} />}
        </div>
      ) : (
        search
      )}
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
        <div
          className={
            preview ? styles.groups : "grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3"
          }
        >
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
                      <span>{entryLabel({ labelKey, href })}</span>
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
