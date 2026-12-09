"use client";

import Link from "next/link";
import { Activity, Play } from "lucide-react";
import { useTranslations } from "next-intl";

import { PageHeader } from "@/components/dashboard/page-header";
import { WorkflowIcon } from "@/components/icons/product-icons";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { Button, Pager, SearchInput, useListControls } from "@/components/ui";
import { usePermissions, useWorkflows } from "@/hooks";
import { ROUTES } from "@/lib/constants";
import { hasManualVersion } from "@/lib/workflows/triggers";
import { Perm } from "@/types/permissions";

export default function WorkflowLauncher() {
  const t = useTranslations("operations");
  const workflowsText = useTranslations("pages.workflows");
  const common = useTranslations("common");
  const { can, isLoading: permissionsLoading } = usePermissions();
  const canView = can(Perm.workflowsView);
  const { workflows, isLoading, error, refetch } = useWorkflows({ enabled: canView });
  const list = useListControls({
    items: workflows.filter((item) => item.current_version_id && item.status !== "archived"),
    matches: (item, query) =>
      item.name.toLowerCase().includes(query) ||
      (item.description ?? "").toLowerCase().includes(query),
  });
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader
        title={t("workflows")}
        description={t("workflowHelp")}
        secondaryActions={
          canView && (
            <Button variant="outline" asChild>
              <Link href={ROUTES.WORKFLOW_ALL_RUNS}>
                <Activity aria-hidden />
                {workflowsText("allRuns")}
              </Link>
            </Button>
          )
        }
      />
      {permissionsLoading || (canView && isLoading) ? (
        <LoadingState variant="pending" />
      ) : !canView ? (
        <EmptyState title={t("noAccess")} />
      ) : error ? (
        <ErrorState cta={{ label: common("retry"), onClick: refetch }} />
      ) : (
        <>
          <SearchInput
            placeholder={workflowsText("searchPlaceholder")}
            value={list.query}
            onChange={list.setQuery}
          />
          {list.visible.length ? (
            <ul className="border-border bg-card divide-border divide-y rounded-xl border">
              {list.visible.map((workflow) => {
                const runs = ROUTES.WORKFLOW_RUNS(workflow.id);
                return (
                  <li key={workflow.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <WorkflowIcon className="text-muted-foreground size-5" aria-hidden />
                    <div className="min-w-36 flex-1">
                      <Link className="font-medium hover:underline" href={runs + "?launch=history"}>
                        {workflow.name}
                      </Link>
                      {workflow.description && (
                        <p className="text-muted-foreground text-sm">{workflow.description}</p>
                      )}
                    </div>
                    <Button variant="ghost" asChild>
                      <Link
                        href={runs + "?launch=history"}
                        aria-label={workflowsText("runsFor", { name: workflow.name })}
                      >
                        <Activity aria-hidden />
                        {workflowsText("runsTitle")}
                      </Link>
                    </Button>
                    {can(Perm.workflowsRun) && hasManualVersion(workflow) && (
                      <Button variant="outline" asChild>
                        <Link href={runs + "?launch=run"}>
                          <Play aria-hidden />
                          {workflowsText("startRun")}
                        </Link>
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              icon={WorkflowIcon}
              title={list.query ? workflowsText("nothingMatches") : t("noWorkflows")}
            />
          )}
          {list.pageCount > 1 && (
            <Pager
              page={list.page}
              pageCount={list.pageCount}
              matched={list.matched}
              total={list.total}
              onPage={list.setPage}
              counted={workflowsText("shownCount", { count: list.total })}
            />
          )}
        </>
      )}
    </div>
  );
}
