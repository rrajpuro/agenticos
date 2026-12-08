import { describe, expect, test } from "bun:test";
import {
  chooseWorkspace,
  classicHref,
  consoleHref,
  type Workspace,
} from "./workspaces.ts";

const spaces: Workspace[] = [
  { id: "personal", slug: "personal", name: "Personal", is_personal: true },
  {
    id: "team",
    slug: "team",
    name: "Team",
    is_personal: false,
    is_default: true,
  },
];
const saved = (id: string) =>
  JSON.stringify({ state: { activeOrgId: id }, version: 0 });

describe("workspace selection", () => {
  test("honors shared Classic preferences only for current memberships", () => {
    expect(chooseWorkspace(spaces, saved("personal"))?.id).toBe("personal");
    expect(chooseWorkspace(spaces, saved("removed"))).toBeNull();
    expect(chooseWorkspace(spaces, null)).toBeNull();
    expect(chooseWorkspace(spaces, "{")).toBeNull();
    expect(chooseWorkspace([spaces[0]!], null)?.id).toBe("personal");
    expect(chooseWorkspace([], saved("team"))).toBe(null);
  });
  test("links a signed-out deep link to login and back to the same conversation", () => {
    expect(consoleHref("login", "abc")).toBe("/svelte/login?id=abc");
    expect(consoleHref("chat", "abc")).toBe("/svelte/chat?id=abc");
    expect(consoleHref("login", null)).toBe("/svelte/login");
    expect(classicHref("abc")).toBe("/classic?to=chat&id=abc");
    expect(classicHref(null, true)).toBe("/classic?to=login");
  });
});
