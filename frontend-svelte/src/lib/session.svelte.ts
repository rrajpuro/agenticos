import { withAuthLock } from "../../../frontend/src/lib/auth-lock.ts";
import { ApiError, readJson } from "./http.ts";
import {
  chooseWorkspace,
  consoleHref,
  ORG_STORAGE,
  type Workspace,
} from "./workspaces.ts";

interface User {
  id: string;
  email: string;
  full_name?: string | null;
  mfa_required?: boolean;
  mfa_verified?: boolean;
}

type Me = User & { access_token: string };
type Login = { user: User } | { mfa_required: true; challenge: string };
type Status = "loading" | "ready" | "anonymous" | "error";

function stored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function identityChanged() {
  // Classic rechecks the cookie when its persisted (non-secret) auth view changes.
  // Removing the view also lets Classic clean up data belonging to a prior user.
  try {
    localStorage.removeItem("auth-storage");
    localStorage.setItem("agenticos:svelte-session", String(Date.now()));
  } catch {
    /* Browser storage may be disabled. Cookie authentication still works. */
  }
}

function currentUser() {
  // /auth/me may rotate the refresh cookie. Share the exact lock used by Classic.
  return withAuthLock(
    (signal) => readJson<Me>("/auth/me", { signal }),
    undefined,
    { cancelOnTimeout: true },
  );
}

class Session {
  user = $state<User | null>(null);
  organizations = $state<Workspace[]>([]);
  activeOrg = $state<Workspace | null>(null);
  status = $state<Status>("loading");
  error = $state("");
  revision = $state(0);
  private epoch = 0;

  /** Never reopen the previous workspace's conversation after an external switch. */
  private leavePreviousConversation(next: Workspace | null) {
    if (!this.activeOrg || this.activeOrg.id === next?.id) return false;
    const url = new URL(window.location.href);
    if (url.pathname !== "/svelte/chat" || !url.searchParams.has("id"))
      return false;
    this.clear("loading");
    window.location.replace(consoleHref("chat", null));
    return true;
  }

  private clear(status: Status) {
    this.epoch++;
    this.revision++;
    this.user = null;
    this.activeOrg = null;
    this.organizations = [];
    this.error = "";
    this.status = status;
  }

  async load(reset = false): Promise<void> {
    if (reset) this.clear("loading");
    const epoch = ++this.epoch;
    try {
      const { access_token: _token, ...user } = await currentUser();
      if (epoch !== this.epoch) return;
      if (this.user && user.id !== this.user.id) {
        this.clear("loading");
        return this.load();
      }
      const orgs =
        user.mfa_required && !user.mfa_verified
          ? { items: [] }
          : await readJson<{ items: Workspace[] }>("/orgs");
      if (epoch !== this.epoch) return;
      const preference = stored(ORG_STORAGE);
      const active =
        chooseWorkspace(orgs.items, preference) ??
        (preference === null
          ? (orgs.items.find((item) => item.id === this.activeOrg?.id) ?? null)
          : null);
      if (this.leavePreviousConversation(active)) return;
      if (this.user?.id !== user.id || this.activeOrg?.id !== active?.id)
        this.revision++;
      this.user = user;
      this.organizations = orgs.items;
      this.activeOrg = active;
      this.error = "";
      this.status = "ready";
    } catch (error) {
      if (epoch !== this.epoch) return;
      if (error instanceof ApiError && error.status === 401) {
        this.clear("anonymous");
      } else if (
        this.status === "ready" &&
        (!(error instanceof ApiError) ||
          error.status === 429 ||
          error.status >= 500)
      ) {
        // A focus recheck can fail during a deploy or while offline. Keep the
        // confirmed page and its draft. A refusal of the session still clears it.
        this.error =
          "Could not refresh your workspace. Check your connection and try again.";
      } else {
        this.clear("error");
        this.error =
          error instanceof Error
            ? error.message
            : "Could not load this session.";
      }
    }
  }

  async accessToken(): Promise<string> {
    const owner = this.user?.id;
    const revision = this.revision;
    if (!owner) throw new Error("Sign in to continue.");
    let me: Me;
    try {
      me = await currentUser();
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        revision === this.revision
      )
        this.clear("anonymous");
      throw error;
    }
    if (owner !== me.id || revision !== this.revision) {
      if (owner !== me.id) await this.load(true);
      throw new Error("Your session changed. Please try again.");
    }
    return me.access_token;
  }

  async login(email: string, password: string): Promise<string | null> {
    const result = await withAuthLock(() =>
      readJson<Login>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }),
    );
    if ("mfa_required" in result) return result.challenge;
    await this.afterLogin();
    return null;
  }

  async verify(challenge: string, code: string) {
    await withAuthLock(() =>
      readJson("/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ challenge, code }),
      }),
    );
    await this.afterLogin();
  }

  private async afterLogin() {
    identityChanged();
    await this.load(true);
  }

  async logout() {
    await withAuthLock(() => readJson("/auth/logout", { method: "POST" }));
    this.clear("anonymous");
    identityChanged();
  }

  selectOrg(id: string) {
    const org = this.organizations.find((item) => item.id === id);
    if (!org || org.id === this.activeOrg?.id) return;
    this.revision++;
    this.activeOrg = org;
    try {
      localStorage.setItem(
        ORG_STORAGE,
        JSON.stringify({ state: { activeOrgId: org.id }, version: 0 }),
      );
    } catch {
      /* Keep the choice for this tab when persistence is unavailable. */
    }
  }

  watch() {
    const onStorage = (event: StorageEvent) => {
      if (event.key === ORG_STORAGE && this.user) {
        const active = chooseWorkspace(this.organizations, event.newValue);
        if (this.leavePreviousConversation(active)) return;
        if (active?.id !== this.activeOrg?.id) {
          this.activeOrg = active;
          this.revision++;
        }
      } else if (
        event.key === "auth-storage" ||
        event.key === "agenticos:svelte-session" ||
        event.key === null
      ) {
        // Profile edits in Classic also update auth-storage. Retain an active
        // stream when the cached owner is unchanged, and verify the cookie again.
        let sameUser = false;
        if (event.key === "auth-storage" && event.newValue && this.user) {
          try {
            const state = JSON.parse(event.newValue)?.state;
            sameUser =
              state?.isAuthenticated === true &&
              state.user?.id === this.user.id;
          } catch {
            /* A missing or unreadable signal requires a fresh session. */
          }
        }
        void this.load(!sameUser);
      }
    };
    const onFocus = () => {
      void this.load();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void this.load(true);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
    };
  }
}

// Only browser-mounted components call these methods. The server renders a public loading shell.
export const session = new Session();
