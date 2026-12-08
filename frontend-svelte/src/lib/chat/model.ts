export interface PageResult<T> {
  items: T[];
  total: number;
}
export interface Agent {
  id: string;
  name: string;
  slug: string;
  status: string;
  can_run: boolean;
  is_starter?: boolean;
  has_avatar?: boolean;
  description?: string | null;
  starters?: string[];
  starter_titles?: Record<string, string>;
  show_starters?: boolean;
}
export interface Conversation {
  id: string;
  title?: string | null;
  created_at: string;
  updated_at?: string | null;
  agents?: { id: string; name: string }[];
  is_archived?: boolean;
  origin?: "api" | "workflow" | "routine" | null;
  share_permission?: string | null;
  running_run_ids?: string[];
}
export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  created_at: string;
  agent_id?: string | null;
  sender?: { name?: string | null } | null;
  client_message_id?: string | null;
  run_status?: string | null;
  run_error?: string | null;
  tool_calls?: { id: string; tool_name: string; status: string }[];
  files?: { id: string; filename: string }[];
}

export function chatListPath(query: string, skip: number) {
  const params = new URLSearchParams({
    limit: "40",
    skip: String(skip),
    hide_api: "true",
    favourites_first: "false",
  });
  if (query.trim()) params.set("search", query.trim());
  return "/conversations?" + params;
}

export function historyPath(id: string, before?: string) {
  const params = new URLSearchParams({ latest: "true", limit: "100" });
  if (before) params.set("before", before);
  return "/conversations/" + encodeURIComponent(id) + "/messages?" + params;
}

export function socketUrl(endpoint: string, organizationId: string) {
  const url = new URL(endpoint);
  if (url.protocol !== "ws:" && url.protocol !== "wss:")
    throw new Error("Invalid chat service address.");
  url.pathname = url.pathname.replace(/\/$/, "") + "/api/v1/ws/agent";
  url.search = new URLSearchParams({
    organization_id: organizationId,
  }).toString();
  return url.toString();
}

export function sessionDay(row: Conversation, now: Date) {
  const date = new Date(row.updated_at ?? row.created_at);
  if (date.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return "Earlier";
}

export function correlationId() {
  // randomUUID is unavailable on plain HTTP LAN installations.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export function errorText(cause: unknown) {
  if (cause instanceof Error && cause.message.trim()) return cause.message;
  return "The request failed. Check your connection and try again.";
}
