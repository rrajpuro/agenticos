import { test, expect } from "./fixtures";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} for the local Svelte handoff journey.`);
  return value;
}

test("retains the public origin, session and conversation across both frontend switches", async ({
  page,
}) => {
  const origin = new URL(required("E2E_BASE_URL")).origin;
  const conversationId = required("E2E_CHAT_ID");
  const email = required("E2E_OWNER_EMAIL");
  const password = required("E2E_OWNER_PASSWORD");

  // Exercise the actual redirect through the public proxy, including its port.
  await page.goto("/svelte/login");
  const signIn = page.getByRole("button", { name: "Sign in", exact: true });
  await expect(signIn).toBeVisible();
  await page.goto("/login");
  await expect(page).toHaveURL(new URL("/svelte/login", origin).href);
  await expect(signIn).toBeVisible();

  const login = await page.request.post("/api/auth/login", { data: { email, password } });
  expect(login.status()).toBe(200);
  const memberships = await page.request.get("/api/orgs");
  expect(memberships.status()).toBe(200);
  const {
    items,
  }: { items: { id: string; name: string; is_default?: boolean; is_personal: boolean }[] } =
    await memberships.json();
  const workspace = process.env.E2E_WORKSPACE
    ? items.find((org) => org.name === process.env.E2E_WORKSPACE)
    : (items.find((org) => org.is_default) ?? items.find((org) => org.is_personal) ?? items[0]);
  if (!workspace)
    throw new Error("Choose a workspace belonging to the test account with E2E_WORKSPACE.");
  await page.evaluate((id) => {
    localStorage.setItem("org-storage", JSON.stringify({ state: { activeOrgId: id }, version: 0 }));
  }, workspace.id);

  // Use a saved turn as evidence that each frontend opened the requested chat.
  const history = await page.request.get(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages?latest=true&limit=20`,
    {
      headers: { "X-Organization-Id": workspace.id },
    },
  );
  expect(history.status()).toBe(200);
  const messages: { items: { id: string; role: string; content: string }[] } = await history.json();
  const marker = messages.items.findLast(
    (message) => message.role === "user" && message.content.trim(),
  );
  if (!marker)
    throw new Error("E2E_CHAT_ID must identify a seeded conversation containing a user message.");
  const query = new URLSearchParams({ id: conversationId });
  const svelte = new URL("/svelte/chat?" + query, origin).href;
  const classic = new URL("/chat?" + query, origin).href;
  const svelteTurn = page.locator("article").filter({ hasText: marker.content }).first();

  await page.goto(svelte);
  await expect(svelteTurn).toBeVisible();
  await page.getByRole("link", { name: "Return to Classic" }).click();
  await expect(page).toHaveURL(classic);
  await expect(page.locator(`[data-message-id="${marker.id}"]`)).toContainText(marker.content);

  const account = page
    .locator("[data-app-sidebar]")
    .getByRole("button")
    .filter({ hasText: email })
    .or(page.locator("[data-app-sidebar]").getByTitle(email, { exact: true }));
  await account.press("Enter");
  await page.getByRole("menuitem", { name: /Appearance/ }).press("ArrowRight");
  await page.getByRole("menuitem", { name: "Open the new Svelte console" }).click();
  await expect(page).toHaveURL(svelte);
  await expect(svelteTurn).toBeVisible();

  await page.goto("/");
  await expect(page).toHaveURL(new URL("/svelte/chat", origin).href);
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toBeVisible();
});
