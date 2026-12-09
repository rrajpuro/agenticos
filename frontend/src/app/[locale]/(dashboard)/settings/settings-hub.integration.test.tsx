import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import {
  ConsolePresentationContext,
  type ConsolePresentationOptions,
} from "@/components/settings/console-experience-provider";
import { ApiError, apiClient } from "@/lib/api-client";
import { Perm, type MyPermissions, type Permission } from "@/types/permissions";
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
        <SettingsHub />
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
