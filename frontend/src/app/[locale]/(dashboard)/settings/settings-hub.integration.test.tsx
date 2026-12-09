import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

import {
  ConsolePresentationContext,
  ConsolePromotionsContext,
  type ConsolePresentationOptions,
} from "@/components/settings/console-experience-provider";
import { ApiError, apiClient } from "@/lib/api-client";
import { Perm, type MyPermissions, type Permission } from "@/types/permissions";
import { useThemeStore } from "@/stores/theme-store";
import { sidebarPromotions } from "@/test-utils/sidebar-promotions";
import { SettingsHub } from "./settings-hub";

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiClient: { get: vi.fn() },
}));
const identity = { user: { is_app_admin: false } };
const selection: { activeOrgId: string | null } = { activeOrgId: null };
vi.mock("@/stores", () => ({
  useAuthStore: (select: (state: typeof identity) => unknown) => select(identity),
  useOrgStore: (select: (state: typeof selection) => unknown) => select(selection),
}));

beforeEach(() => useThemeStore.setState({ designPreview: false }));

const policy: ConsolePresentationOptions = {
  dashboardDefault: null,
  pending: false,
  navigation: null,
  desktopInstallPrompt: false,
  productNotices: false,
  problem: false,
};

function mount(
  grants: Permission[] | ApiError,
  presentation = policy,
  appAdmin = false,
  orgId: string | null = "workspace-1",
  promotions = sidebarPromotions(),
) {
  selection.activeOrgId = orgId;
  identity.user.is_app_admin = appAdmin;
  vi.mocked(apiClient.get).mockImplementation(async (path: string) => {
    if (path === "/orgs") return { items: orgId ? [{ id: orgId }] : [] };
    if (path === "/assistant") return { can_configure: false };
    if (grants instanceof ApiError) throw grants;
    return {
      organization_id: "workspace-1",
      user_id: "reader",
      is_app_admin: appAdmin,
      role: "member",
      permissions: grants.map((permission) => ({ permission, scope: "own" })),
    } satisfies MyPermissions;
  });
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ConsolePresentationContext.Provider value={presentation}>
        <ConsolePromotionsContext value={promotions}>
          <SettingsHub />
        </ConsolePromotionsContext>
      </ConsolePresentationContext.Provider>
    </QueryClientProvider>,
  );
}

it("shows permitted setup pages, including personally unpinned pages, and keeps organization exclusions", async () => {
  mount([Perm.agentsView, Perm.secretsView, Perm.workflowsView], {
    ...policy,
    navigation: ["agents", "datasets"],
    hiddenNavigation: ["vault"],
  });
  expect(await screen.findByRole("link", { name: "Agents" })).toHaveAttribute("href", "/agents");
  expect(screen.getByRole("link", { name: "Vault" })).toHaveAttribute("href", "/vault");
  expect(screen.queryByRole("link", { name: "Datasets" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Workflows" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Deployment administration" })).toBeNull();
  expect(screen.queryByRole("link", { name: "AI & services" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Security" })).toBeNull();
  expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute(
    "href",
    "/settings/profile",
  );
  expect(screen.getByRole("link", { name: "Members" })).toHaveAttribute(
    "href",
    "/orgs/workspace-1/members",
  );
  expect(screen.queryByRole("link", { name: "Desktop app" })).toBeNull();
});

it("locates deployment settings for app admins and filters labels, categories and empty results", async () => {
  const user = userEvent.setup();
  mount([Perm.workflowsView, Perm.collectionsView, Perm.orgSettings], policy, true);
  expect(await screen.findByRole("region", { name: "Deployment administration" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Deployment" })).toHaveAttribute(
    "href",
    "/admin/settings",
  );
  const search = screen.getByRole("textbox", { name: "Search settings" });
  await user.type(search, "providers");
  expect(screen.getByRole("link", { name: "AI & services" })).toHaveAttribute(
    "href",
    "/orgs/workspace-1/members?tab=assistant",
  );
  await user.clear(search);
  await user.type(search, "MCP");
  expect(screen.getByRole("link", { name: "Integrations" })).toHaveAttribute(
    "href",
    "/mcp-servers",
  );
  await user.clear(search);
  await user.type(search, "KNOWLEDGE &");
  expect(screen.getByRole("link", { name: "Knowledge bases" })).toHaveAttribute("href", "/rag");
  expect(screen.queryByRole("link", { name: "Workflows" })).toBeNull();
  await user.clear(search);
  await user.type(search, "workflows");
  expect(screen.getByRole("link", { name: "Workflows" })).toHaveAttribute("href", "/workflows");
  await user.type(search, "xyzzy");
  expect(screen.getByRole("status")).toHaveTextContent("No settings match your search.");
  await user.keyboard("{Escape}");
  expect(screen.getByRole("link", { name: "Profile" })).toBeVisible();
});

it("keeps deployment administration reachable when the active organization refuses a permissions read", async () => {
  mount(new ApiError(404, "Organization not found"), policy, true);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Some workspace settings could not be loaded.",
  );
  expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Deployment" })).toHaveAttribute(
    "href",
    "/admin/settings",
  );
  expect(screen.queryByRole("link", { name: "Agents" })).toBeNull();
});

it("omits links that require a workspace when the account has no memberships", async () => {
  mount([], policy, true, null);
  expect(await screen.findByRole("link", { name: "Deployment" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Profile" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Members" })).toBeNull();
  expect(screen.queryByRole("link", { name: "AI & services" })).toBeNull();
});

it("shows eligible setup with its real resume link and dismissal, and indexes personal Inbox preferences in preview", async () => {
  useThemeStore.setState({ designPreview: true });
  const promotion = sidebarPromotions([{ kind: "onboarding", scope: "personal", snooze_days: 1 }]);
  const view = mount([], policy, false, "workspace-1", promotion);
  expect(await screen.findByRole("link", { name: /Finish setup/ })).toHaveAttribute(
    "href",
    "/onboarding",
  );
  await userEvent.click(screen.getByRole("button", { name: "Remind me tomorrow" }));
  expect(promotion.dismissOnboarding).toHaveBeenCalledOnce();
  await userEvent.type(
    screen.getByRole("textbox", { name: "Search settings" }),
    "Inbox preferences",
  );
  expect(screen.getByRole("link", { name: "Inbox preferences" })).toHaveAttribute(
    "href",
    "/settings/notifications#inbox-preferences",
  );
  view.unmount();
  mount([], policy);
  expect(screen.queryByRole("link", { name: /Finish setup/ })).toBeNull();
});

it("indexes the preview's operational links next to their configuration pages", async () => {
  useThemeStore.setState({ designPreview: true });
  mount([Perm.workflowsView, Perm.workflowsRun, Perm.collectionsView]);
  expect(await screen.findByRole("link", { name: "Run workflows" })).toHaveAttribute(
    "href",
    "/workflows/launch",
  );
  expect(screen.getByRole("link", { name: "Workflows" })).toHaveAttribute("href", "/workflows");
  expect(screen.getByRole("link", { name: "Search knowledge" })).toHaveAttribute(
    "href",
    "/rag/search",
  );
  expect(screen.getByRole("link", { name: "Knowledge bases" })).toHaveAttribute("href", "/rag");
  expect(screen.getAllByRole("link", { name: "Documents" })).toHaveLength(1);
  const search = screen.getByRole("textbox", { name: "Search settings" });
  await userEvent.type(search, "docs");
  expect(screen.getByRole("link", { name: "Documents" })).toHaveAttribute("href", "/documents");
  expect(screen.queryByRole("link", { name: "Search knowledge" })).toBeNull();
});

it("preserves role access and organization presentation on read-only and hidden task links", async () => {
  useThemeStore.setState({ designPreview: true });
  const offered = { ...policy, navigation: ["workflows", "knowledgeBases"] };
  const first = mount([Perm.workflowsView], offered);
  expect(await screen.findByRole("link", { name: "Published workflows" })).toHaveAttribute(
    "href",
    "/workflows/launch",
  );
  expect(screen.queryByRole("link", { name: "Run workflows" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Search knowledge" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Documents" })).toBeNull();
  first.unmount();
  mount([Perm.workflowsRun, Perm.collectionsView], {
    ...policy,
    navigation: ["workflows"],
    hiddenNavigation: ["documents"],
  });
  expect(await screen.findByRole("link", { name: "Documents" })).toHaveAttribute(
    "href",
    "/documents",
  );
  expect(screen.queryByRole("link", { name: "Run workflows" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Search knowledge" })).toBeNull();
});

it("keeps the Classic Settings index focused on its existing destinations", async () => {
  mount([Perm.workflowsRun, Perm.workflowsView, Perm.collectionsView]);
  expect(await screen.findByRole("link", { name: "Workflows" })).toHaveAttribute(
    "href",
    "/workflows",
  );
  expect(screen.getByRole("link", { name: "Knowledge bases" })).toHaveAttribute("href", "/rag");
  expect(screen.queryByRole("link", { name: "Run workflows" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Search knowledge" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Documents" })).toBeNull();
});
