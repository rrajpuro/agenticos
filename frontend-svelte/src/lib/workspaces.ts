export interface Workspace {
  id: string;
  name: string;
  slug: string;
  is_personal: boolean;
  is_default?: boolean;
  require_mfa?: boolean;
}

export const ORG_STORAGE = "org-storage";

/** Classic's persisted choice is a hint. The authenticated list owns membership. */
export function chooseWorkspace(
  items: Workspace[],
  saved: string | null,
): Workspace | null {
  let id: unknown;
  try {
    id = saved && JSON.parse(saved)?.state?.activeOrgId;
  } catch {
    /* Older or invalid preference. */
  }
  return (
    items.find((item) => item.id === id) ??
    (items.length === 1 ? items[0]! : null)
  );
}

export function classicHref(id: string | null, login = false): string {
  const query = new URLSearchParams({ to: login ? "login" : "chat" });
  if (!login && id) query.set("id", id);
  return "/classic?" + query;
}

/** Only the supported chat route and its conversation are carried through sign-in. */
export function consoleHref(path: "login" | "chat", id: string | null) {
  const query = new URLSearchParams();
  if (id) query.set("id", id);
  return "/svelte/" + path + (query.size ? "?" + query : "");
}
