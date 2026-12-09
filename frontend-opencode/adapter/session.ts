import { withAuthLock } from "../shared/auth-lock";

export interface Workspace {
  id: string;
  name: string;
  is_default?: boolean;
  is_personal?: boolean;
  require_mfa?: boolean;
}
interface Me {
  id: string;
  full_name?: string;
  email?: string;
  access_token: string;
  mfa_required?: boolean;
  mfa_verified?: boolean;
}
export interface Page<T> {
  items: T[];
  total: number;
}
export const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export function storedWorkspace(raw: string | null): string | undefined {
  try {
    return raw ? JSON.parse(raw).state?.activeOrgId : undefined;
  } catch {
    return undefined;
  }
}
function savedOrg() {
  try {
    return storedWorkspace(localStorage.getItem("org-storage"));
  } catch {
    return undefined;
  }
}

async function read<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch("/api" + path, {
    ...init,
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!response.ok) {
    const error = await response.json().catch(() => undefined);
    const reason =
      error?.error?.message ?? error?.detail?.message ?? error?.detail;
    throw new ApiFailure(
      response.status,
      typeof reason === "string"
        ? reason
        : `Request failed (${response.status}).`,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

function currentUser() {
  return withAuthLock((signal) => read<Me>("/auth/me", { signal }), undefined, {
    cancelOnTimeout: true,
  });
}

function login() {
  const entry = new URLSearchParams(location.search);
  const internal = location.pathname.match(
    /\/session\/ses_([\da-f-]+)\/?$/i,
  )?.[1];
  const id = entry.get("id") ?? internal;
  const project = entry.get("project");
  const target =
    "/open-opencode" +
    (id && uuid.test(id)
      ? "?id=" + id
      : project && uuid.test(project)
        ? "?project=" + project
        : "");
  location.replace("/login?returnTo=" + encodeURIComponent(target));
}

export async function openSession() {
  let me: Me;
  try {
    me = await currentUser();
  } catch (error) {
    if (error instanceof ApiFailure && error.status === 401) login();
    throw error;
  }
  if (me.mfa_required && !me.mfa_verified) {
    location.replace("/chat?mfa=required");
    throw new ApiFailure(401, "Complete sign-in to continue.");
  }
  const { items: organizations } = await read<Page<Workspace>>("/orgs");
  const saved = savedOrg();
  const organization =
    organizations.find((o) => o.id === saved) ??
    organizations.find((o) => o.is_default) ??
    organizations.find((o) => o.is_personal) ??
    organizations[0];
  if (!organization) {
    location.replace("/orgs");
    throw new ApiFailure(403, "Choose a workspace to continue.");
  }
  const user = { id: me.id, name: me.full_name || me.email || me.id };
  const controller = new AbortController();
  // The server's workspace gate also applies when step-up is required after login.
  if (organization.require_mfa && !me.mfa_verified) {
    location.replace("/chat?mfa=required");
    throw new ApiFailure(401, "Workspace verification required.");
  }
  async function token() {
    controller.signal.throwIfAborted();
    let next: Me;
    try {
      next = await currentUser();
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 401) {
        dispose();
        login();
      }
      throw error;
    }
    controller.signal.throwIfAborted();
    if (next.id !== user.id) {
      dispose();
      location.replace("/opencode/");
      throw new ApiFailure(401, "Your account changed.");
    }
    return next.access_token;
  }
  async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!path.startsWith("/") || path.startsWith("//"))
      throw new ApiFailure(400, "Invalid API path.");
    const signal = init.signal
      ? AbortSignal.any([controller.signal, init.signal])
      : controller.signal;
    const headers = new Headers(init.headers);
    headers.set("X-Organization-Id", organization!.id);
    if (init.body) headers.set("Content-Type", "application/json");
    const execute = async () => {
      const data = await read<T>(path, { ...init, headers, signal });
      signal.throwIfAborted();
      return data;
    };
    try {
      return await execute();
    } catch (error) {
      if (
        !(error instanceof ApiFailure) ||
        error.status !== 401 ||
        signal.aborted
      )
        throw error;
      await token();
      return execute();
    }
  }
  function change() {
    dispose();
    location.replace("/opencode/");
  }
  function storage(event: StorageEvent) {
    if (
      event.key === "org-storage" &&
      storedWorkspace(event.newValue) !== organization?.id
    )
      change();
    if (event.key === "auth-storage") void token().catch(() => {});
  }
  function revalidate() {
    if (document.visibilityState === "visible") void token().catch(() => {});
  }
  function dispose() {
    controller.abort();
    window.removeEventListener("storage", storage);
    document.removeEventListener("visibilitychange", revalidate);
  }
  function switchOrganization(id: string) {
    if (id === organization?.id) return;
    if (!organizations.some((org) => org.id === id))
      throw new ApiFailure(403, "Workspace not available.");
    localStorage.setItem(
      "org-storage",
      JSON.stringify({ state: { activeOrgId: id }, version: 0 }),
    );
    change();
  }
  window.addEventListener("storage", storage);
  document.addEventListener("visibilitychange", revalidate);
  return {
    user,
    organization,
    organizations,
    api,
    token,
    switchOrganization,
    dispose,
    signal: controller.signal,
  };
}
export type Session = Awaited<ReturnType<typeof openSession>>;
