import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MainViewport } from "./main-viewport";

let path = "/en/chat";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

it("omits the empty native strip and page padding for chat in every locale", () => {
  const view = render(<MainViewport>Chat</MainViewport>);
  for (const route of ["/en/chat", "/pl/chat", "/de/chat", "/chat"]) {
    path = route;
    view.rerender(<MainViewport>Chat</MainViewport>);
    expect(view.container.querySelector(".console-workspace-bar")).toBeNull();
    expect(view.container.querySelector(".window-drag-strip")).toBeNull();
    expect(view.container.querySelector(".chat-window-drag-region")).toHaveAttribute(
      "data-tauri-drag-region",
    );
    expect(screen.getByRole("main")).toHaveClass("p-0");
    expect(screen.getByRole("main")).not.toHaveClass("pt-(--page-inset-top)");
  }
});

it("restores the ordinary page frame when leaving chat", () => {
  path = "/en/chat";
  const view = render(<MainViewport>Page</MainViewport>);
  for (const route of ["/en/agents", "/en/chatty"]) {
    path = route;
    view.rerender(<MainViewport>Page</MainViewport>);
    expect(view.container.querySelector(".window-drag-strip")).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveClass("pt-(--page-inset-top)");
    expect(view.container.querySelector(".chat-window-drag-region")).toBeNull();
    expect(screen.getByRole("main")).not.toHaveClass("p-0");
  }
});

it("names the route in the workspace bar and opens the existing command palette", () => {
  path = "/de/agents/demo";
  const view = render(<MainViewport>Content</MainViewport>);
  const bar = within(view.container.querySelector<HTMLElement>(".console-workspace-bar")!);
  expect(bar.getByText("Agents")).toBeInTheDocument();
  const open = vi.fn();
  window.addEventListener("command-palette:open", open, { once: true });
  fireEvent.click(bar.getByRole("button", { name: "Search or jump to…" }));
  expect(open).toHaveBeenCalledOnce();
  for (const settingsPath of ["/settings", "/settings/profile"]) {
    path = settingsPath;
    view.rerender(<MainViewport>Settings content</MainViewport>);
    expect(bar.getByText("Settings")).toBeInTheDocument();
  }
  path = "/unknown";
  view.rerender(<MainViewport>Page missing</MainViewport>);
  expect(bar.getByText("Workspace")).toBeInTheDocument();
  expect(bar.queryByText("Settings")).toBeNull();
});
