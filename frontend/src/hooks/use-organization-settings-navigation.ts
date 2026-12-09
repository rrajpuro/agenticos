import {
  Archive,
  CreditCard,
  History,
  LockKeyhole,
  Network,
  ShieldCheck,
  Sparkles,
  Users,
  UsersRound,
} from "lucide-react";

import type { PageTab } from "@/components/dashboard/page-tabs";
import { useAssistant } from "@/hooks/use-assistant";
import { useTenantId } from "@/hooks/use-organizations";
import { usePermissions } from "@/hooks/use-permissions";
import { ROUTES } from "@/lib/constants";
import { useOrgStore } from "@/stores";
import { Perm } from "@/types/permissions";

/** The same tenant-bound tabs appear in the settings directory and on the organization itself. */
export function useOrganizationSettingsNavigation(id: string | null) {
  const { can } = usePermissions();
  const activeOrgId = useOrgStore((state) => state.activeOrgId);
  const tenantId = useTenantId();
  const current = id !== null && tenantId === id;
  const memberHref = id ? ROUTES.ORG_MEMBERS(id) : "";
  const canManage = current && can(Perm.membersManage);
  const canSettings = current && can(Perm.orgSettings);
  const canSeeAllAccountActivity = current && can(Perm.orgDelete);
  const canBudget = current && can(Perm.budgetsManage);
  const canGovern = canBudget || (current && can(Perm.approvalsDecide)) || canSettings;
  const { assistant } = useAssistant({ enabled: id !== null && activeOrgId === id });
  const canConfigureAssistant =
    activeOrgId === id && !!assistant?.can_configure && !!assistant.agent_id;
  const canSystemServices = canBudget;
  const canShowServices =
    canConfigureAssistant || canSystemServices || canSettings || (id !== null && tenantId !== id);
  const routes = {
    governance: `${memberHref}?tab=governance`,
    security: `${memberHref}?tab=security`,
    "account-activity": `${memberHref}?tab=account-activity`,
    assistant: `${memberHref}?tab=assistant`,
  };
  const tabs: PageTab[] = id
    ? [
        { href: memberHref, labelKey: "members", icon: Users, tour: "org-tab-members" },
        { href: ROUTES.ORG_ROLES(id), labelKey: "roles", icon: ShieldCheck, tour: "org-tab-roles" },
        {
          href: ROUTES.ORG_GROUPS(id),
          labelKey: "groups",
          icon: UsersRound,
          tour: "org-tab-groups",
        },
      ]
    : [];
  if (id && canManage)
    tabs.push({
      href: ROUTES.ORG_DIRECTORY(id),
      labelKey: "directory",
      icon: Network,
      tour: "org-tab-directory",
    });
  if (canGovern)
    tabs.push({
      href: routes.governance,
      labelKey: "budgetAndApprovals",
      icon: CreditCard,
      tour: "org-tab-governance",
    });
  if (canSettings)
    tabs.push({
      href: routes.security,
      labelKey: "security",
      icon: LockKeyhole,
      tour: "org-tab-security",
    });
  if (canSeeAllAccountActivity)
    tabs.push({ href: routes["account-activity"], labelKey: "accountActivity", icon: History });
  if (id && canSettings)
    tabs.push({
      href: ROUTES.ORG_RETENTION(id),
      labelKey: "dataRetention",
      icon: Archive,
      tour: "org-tab-retention",
    });
  if (canShowServices)
    tabs.push({
      href: routes.assistant,
      labelKey: "aiAndServices",
      icon: Sparkles,
      tour: "org-tab-assistant",
    });

  return {
    memberHref,
    routes,
    tabs,
    assistant,
    canSettings,
    canSeeAllAccountActivity,
    canBudget,
    canGovern,
    canConfigureAssistant,
    canSystemServices,
    canShowServices,
  };
}
