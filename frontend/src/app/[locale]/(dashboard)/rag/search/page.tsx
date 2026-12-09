"use client";

import { BookOpen, LockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";

import { PageHeader } from "@/components/dashboard/page-header";
import { SearchTab } from "@/components/rag/search-tab";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { useKnowledgeBases } from "@/hooks/use-knowledge-bases";
import { usePermissions } from "@/hooks/use-permissions";
import { Perm } from "@/types/permissions";

function SearchableBases() {
  const t = useTranslations("pages.kb");
  const operations = useTranslations("operations");
  const { kbs, isLoading, listError, fetchKBs } = useKnowledgeBases();
  if (listError)
    return (
      <ErrorState
        title={t("listFailedTitle")}
        description={t("listFailedDescription")}
        cta={{ label: t("retry"), onClick: fetchKBs }}
      />
    );
  if (!isLoading && !kbs.length)
    return <EmptyState icon={BookOpen} title={operations("noKnowledge")} />;
  return <SearchTab kbs={kbs} loading={isLoading} showCollectionLinks={false} />;
}

export default function KnowledgeSearchPage() {
  const t = useTranslations("operations");
  const common = useTranslations("common");
  const { can, isLoaded, error, refetch } = usePermissions();
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4">
      <PageHeader title={t("searchKnowledge")} />
      {error ? (
        <ErrorState cta={{ label: common("retry"), onClick: () => void refetch() }} />
      ) : !isLoaded ? (
        <LoadingState variant="pending" />
      ) : can(Perm.collectionsView) ? (
        <SearchableBases />
      ) : (
        <EmptyState icon={LockKeyhole} title={t("noAccess")} />
      )}
    </div>
  );
}
