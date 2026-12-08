import { test, expect } from "./fixtures";

test("adopts the first streamed turn without reopening it from history", async ({ page }) => {
  const email = process.env.E2E_OWNER_EMAIL;
  const password = process.env.E2E_OWNER_PASSWORD;
  const workspace = process.env.E2E_WORKSPACE;
  if (!email || !password || !workspace)
    throw new Error("Set E2E_OWNER_EMAIL, E2E_OWNER_PASSWORD and E2E_WORKSPACE for this journey.");

  const login = await page.request.post("/api/auth/login", { data: { email, password } });
  expect(login.status()).toBe(200);
  await page.goto("/svelte/chat");
  await page
    .getByRole("combobox", { name: "Workspace", exact: true })
    .selectOption({ label: workspace });
  const open = page.getByRole("button", { name: "Open chat", exact: true });
  if (await open.isVisible()) await open.click();
  const agent = process.env.E2E_SVELTE_AGENT || "Local Stub";
  await page.getByRole("combobox", { name: "Agent", exact: true }).selectOption({ label: agent });
  const marker = "PONG-SVELTE-" + Date.now();
  await page
    .getByRole("textbox", { name: "Message", exact: true })
    .fill("Reply with exactly " + marker);
  await page.getByRole("button", { name: "Send message", exact: true }).click();

  // Both signals matter: shallow routing can change the address bar while the
  // active page still renders its draft. Reopening the sidebar row hides that bug.
  await expect(page).toHaveURL(
    (url) => url.pathname === "/svelte/chat" && !!url.searchParams.get("id"),
  );
  const id = new URL(page.url()).searchParams.get("id")!;
  const reply = page.locator("article").getByText(marker, { exact: true });
  await expect(reply).toBeVisible();
  await expect(page.getByRole("link", { name: "Return to Classic" })).toHaveAttribute(
    "href",
    "/classic?to=chat&id=" + id,
  );
  await expect(
    page.getByRole("navigation", { name: "Conversations" }).locator('[aria-current="page"]'),
  ).toBeVisible();
  await page.reload();
  await expect(reply).toBeVisible();
});
