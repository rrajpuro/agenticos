import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import {
  ConsolePresentationContext,
  type ConsolePresentationOptions,
} from "@/components/settings/console-experience-provider";
import { apiClient } from "@/lib/api-client";
import { Perm, type MyPermissions, type Permission } from "@/types/permissions";
import { SettingsHub } from "./settings-hub";

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api-client")>()),
  apiClient: { get: vi.fn() },
}));
vi.mock("@/stores", () => ({
  useOrgStore: (select: (state: { activeOrgId: string }) => unknown) =>
    select({ activeOrgId: "workspace-1" }),
}));

const policy: ConsolePresentationOptions = {
  dashboardDefault: null,
  pending: false,
  navigation: null,
  desktopInstallPrompt: false,
  productNotices: false,
  problem: false,
};

function mount(grants: Permission[], presentation = policy, appAdmin = false) {
  vi.mocked(apiClient.get).mockResolvedValue({
    organization_id: "workspace-1",
    user_id: "reader",
    is_app_admin: appAdmin,
    role: "member",
    permissions: grants.map((permission) => ({ permission, scope: "own" })),
  } satisfies MyPermissions);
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
  expect(await screen.findByRole("link", { name: "Agents", exact: true })).toHaveAttribute(
    "href",
    "/agents",
  );
  expect(screen.getByRole("link", { name: "Vault", exact: true })).toHaveAttribute(
    "href",
    "/vault",
  );
  expect(screen.queryByRole("link", { name: "Datasets" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Workflows" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Deployment administration" })).toBeNull();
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
  mount([Perm.workflowsView, Perm.collectionsView], policy, true);
  expect(await screen.findByRole("region", { name: "Deployment administration" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Deployment", exact: true })).toHaveAttribute(
    "href",
    "/admin/settings",
  );
  const search = screen.getByRole("textbox", { name: "Search settings" });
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
