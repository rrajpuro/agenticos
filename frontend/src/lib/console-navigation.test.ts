import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import {
  CONFIGURABLE_NAVIGATION_GROUPS,
  CONFIGURATION_GROUPS,
  NAV_GROUPS,
  OPERATIONS_GROUPS,
  presentedNavigation,
  settingsIsActive,
} from "./nav-sections";

it("keeps the API navigation vocabulary aligned with the actual registry", () => {
  const source = readFileSync(
    resolve(process.cwd(), "../backend/app/schemas/console_presentation.py"),
    "utf8",
  );
  const union = source.match(/NavigationEntry = Literal\[([\s\S]*?)\]/)?.[1] ?? "";
  const backend = [...union.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  const frontend = CONFIGURABLE_NAVIGATION_GROUPS.flatMap((group) =>
    group.items.map((item) => item.labelKey),
  );
  expect(backend.sort()).toEqual(frontend.sort());
});
it("keeps the unchanged default and identity/admin navigation", () => {
  expect(presentedNavigation(NAV_GROUPS, null)).toEqual(NAV_GROUPS);
  expect(
    presentedNavigation(NAV_GROUPS, []).every((group) => group.adminOnly || group.switcherOnly),
  ).toBe(true);
});
it("keeps Documents visible without a collapsed builder section in the simple preset", () => {
  const groups = presentedNavigation(NAV_GROUPS, ["chat", "inbox", "allProjects", "documents"]);
  const knowledge = groups.find((group) => group.labelKey === "knowledge");
  expect(knowledge?.collapsible).toBe(false);
  expect(knowledge?.items.map((item) => item.labelKey)).toEqual(["documents"]);
});

it("keeps the same policy and permission on operational and configuration destinations", () => {
  const catalog = NAV_GROUPS.flatMap((group) => group.items);
  for (const entry of OPERATIONS_GROUPS.flatMap((group) => group.items)) {
    const original = catalog.find((item) => item.labelKey === entry.labelKey);
    expect(original).toBeDefined();
    expect(entry.permission).toBe(original?.permission);
  }
  expect(CONFIGURATION_GROUPS.flatMap((group) => group.items.map((item) => item.href))).toEqual(
    expect.arrayContaining([
      "/agents",
      "/documents",
      "/rag",
      "/workflows",
      "/mcp-servers",
      "/admin",
    ]),
  );
  for (const page of [
    "/documents",
    "/documents/folder",
    "/rag/search",
    "/workflows/launch",
    "/pl/workflows/wf/runs",
    "/workflows/wf/runs/r1",
    "/workflows/runs",
    "/en/skills/s1",
    "/pl/settings/profile",
    "/workflows/wf",
    "/rag/kb",
    "/orgs/acme/members",
    "/admin",
  ]) {
    expect(settingsIsActive(page), page).toBe(true);
  }
  for (const page of ["/chat", "/apps", "/projects/123"]) {
    expect(settingsIsActive(page), page).toBe(false);
  }
  expect(OPERATIONS_GROUPS.flatMap((group) => group.items.map((item) => item.href))).toEqual([
    "/dashboard",
    "/chat",
    "/inbox",
    "/runs",
    "/work",
    "/apps",
    "/projects",
  ]);
});
