import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import { Perm } from "@/types/permissions";
import WorkflowLauncher from "./page";

const state = vi.hoisted(() => ({ view: true, run: true }));
const list = vi.hoisted(() => vi.fn());
vi.mock("@/hooks", () => ({
  usePermissions: () => ({
    can: (permission: string) => (permission === Perm.workflowsView ? state.view : state.run),
  }),
  useWorkflows: (options: { enabled: boolean }) => list(options),
}));
vi.mock("@/components/dashboard/page-header", () => ({
  PageHeader: ({ title, secondaryActions }: { title: string; secondaryActions: ReactNode }) => (
    <header>
      <h1>{title}</h1>
      {secondaryActions}
    </header>
  ),
}));
beforeEach(() => {
  state.view = true;
  state.run = true;
  const manual = {
    id: "manual",
    name: "Close the month",
    status: "published",
    current_version_id: "v1",
    live_trigger: "trigger.manual",
  };
  list.mockReturnValue({
    workflows: [
      manual,
      { ...manual, id: "timer", name: "Nightly sync", live_trigger: "trigger.schedule" },
      { ...manual, id: "draft", name: "Unpublished", current_version_id: null },
      { ...manual, id: "archive", name: "Retired", status: "archived" },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  });
});
it("opens live runs directly and lists automatically triggered workflows with history only", () => {
  render(<WorkflowLauncher />);
  expect(screen.getByRole("link", { name: "Start a run" })).toHaveAttribute(
    "href",
    "/workflows/manual/runs?launch=run",
  );
  expect(screen.getByRole("link", { name: "Nightly sync" })).toHaveAttribute(
    "href",
    "/workflows/timer/runs?launch=history",
  );
  expect(screen.queryByText("Unpublished")).toBeNull();
  expect(screen.queryByText("Retired")).toBeNull();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Nightly" } });
  expect(screen.queryByRole("link", { name: "Close the month" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Start a run" })).toBeNull();
});
it("offers history to a viewer and skips the workflow list without view access", () => {
  state.run = false;
  const view = render(<WorkflowLauncher />);
  expect(screen.getByRole("link", { name: "Close the month" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Start a run" })).toBeNull();
  state.view = false;
  view.rerender(<WorkflowLauncher />);
  expect(list).toHaveBeenLastCalledWith({ enabled: false });
  expect(screen.queryByRole("link", { name: "Close the month" })).toBeNull();
});
