// The web GUI uses these bindings only after AgenticOS validates the session.
import type { AgenticOSAdapter } from "./adapter";

let active: AgenticOSAdapter | undefined;
export function bind(adapter: AgenticOSAdapter) {
  active = adapter;
}

export function agenticOS(): AgenticOSAdapter {
  if (!active) throw new Error("AgenticOS workspace is not ready");
  return active;
}

export function storageKey(key: string) {
  const { user, organization } = agenticOS();
  return `agenticos-opencode:${user.id}:${organization.id}:${key}`;
}
