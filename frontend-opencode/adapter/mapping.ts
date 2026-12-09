import type {
  AgentInfo,
  JsonValue,
  SessionMessageAssistantTool,
  ModelInfo,
  ModelRef,
  Project,
  SessionInfo,
  SessionMessageInfo,
  TokenUsageInfo,
} from "@opencode/client/promise";
import { ApiFailure, uuid } from "./session";

export type Conversation = {
  id: string;
  title?: string | null;
  project_id?: string | null;
  created_at: string;
  updated_at?: string | null;
  user_id?: string | null;
  is_archived?: boolean;
  origin?: string | null;
  share_permission?: "view" | "edit" | null;
  agents?: { id: string; slug: string; name: string }[];
  running_since?: string | null;
};
export type ProjectRow = {
  id: string;
  name: string;
  created_at: string;
  updated_at?: string | null;
  can_use?: boolean;
};
export type AgentRow = {
  id: string;
  slug: string;
  name: string;
  description?: string;
  status: string;
  can_run: boolean;
  published_model?: {
    model: string;
    provider: string;
    label: string;
    profile_id: string;
  } | null;
};
export type Message = {
  id: string;
  client_message_id?: string | null;
  role: "user" | "system" | "assistant";
  content: string;
  thinking?: string | null;
  created_at: string;
  agent_id?: string | null;
  model_name?: string | null;
  run_status?: string | null;
  run_error?: string | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  cost_usd?: string | null;
  tool_calls?: {
    tool_call_id: string;
    tool_name: string;
    args: Record<string, JsonValue>;
    result?: string | null;
    status: string;
    started_at: string;
    completed_at?: string | null;
  }[];
};
export const rootDirectory = "/workspace";
export const globalProject = "workspace";
export function projectDirectory(id: string | null) {
  if (id && !uuid.test(id)) throw new ApiFailure(400, "Invalid project ID.");
  return id ? "/projects/" + id : rootDirectory;
}
export function projectId(directory: string | null) {
  if (!directory || directory === rootDirectory || directory === "/")
    return null;
  const match = directory.match(/^\/projects\/([^/]+)\/?$/);
  if (!match || !uuid.test(match[1]!))
    throw new ApiFailure(404, "Project not found.");
  return match[1]!;
}
export function openCodeSessionId(id: string) {
  if (!uuid.test(id)) throw new ApiFailure(400, "Invalid conversation ID.");
  return "ses_" + id;
}
export function conversationId(sid: string) {
  const id = sid.replace(/^ses_/, "");
  if (!uuid.test(id)) throw new ApiFailure(400, "Invalid conversation ID.");
  return id;
}
export const tokens = (): TokenUsageInfo => ({
  input: 0,
  output: 0,
  reasoning: 0,
  cache: { read: 0, write: 0 },
});
export function project(row: ProjectRow): Project {
  const created = Date.parse(row.created_at),
    updated = Date.parse(row.updated_at || row.created_at);
  return {
    id: row.id,
    canonical: projectDirectory(row.id),
    name: row.name,
    time: { created, updated, active: updated },
    sandboxes: [],
  };
}
export const defaultModel = { id: "agent-default", providerID: "agenticos" };
export function modelRef(agent: AgentRow | undefined): ModelRef {
  const model = agent?.published_model;
  return model ? { id: model.model, providerID: model.provider } : defaultModel;
}
export function agent(row: AgentRow): AgentInfo {
  return {
    id: row.slug,
    name: row.name,
    description: row.description,
    model: modelRef(row),
    mode: "primary",
    hidden: false,
    request: { settings: {}, headers: {}, body: {} },
    permissions: [],
  };
}
export function model(row: AgentRow): ModelInfo {
  const ref = modelRef(row);
  return {
    ...ref,
    modelID: ref.id,
    name:
      row.published_model?.label ||
      row.published_model?.model ||
      "Agent default",
    capabilities: { tools: true, input: ["text"], output: ["text"] },
    variants: [],
    time: { released: 0 },
    cost: [],
    status: "active",
    enabled: true,
    limit: { context: 0, output: 0 },
  };
}
export function sessionInfo(
  row: Conversation,
  selected?: AgentRow,
): SessionInfo {
  const created = Date.parse(row.created_at),
    updated = Date.parse(row.updated_at || row.created_at);
  return {
    id: openCodeSessionId(row.id),
    projectID: row.project_id || globalProject,
    title: row.title || undefined,
    agent: selected?.slug || row.agents?.[0]?.slug,
    model: selected ? modelRef(selected) : undefined,
    cost: 0,
    tokens: tokens(),
    time: { created, updated, archived: row.is_archived ? updated : undefined },
    location: { directory: projectDirectory(row.project_id || null) },
  };
}
export function message(
  row: Message,
  actors: NonNullable<Conversation["agents"]> = [],
  catalog: AgentRow[] = [],
): SessionMessageInfo {
  const id =
    row.role === "user" && row.client_message_id?.startsWith("msg_")
      ? row.client_message_id
      : "msg_" + row.id;
  const time = { created: Date.parse(row.created_at) };
  if (row.role !== "assistant")
    return { id, time, type: row.role, text: row.content };
  const actor =
    actors.find((a) => a.id === row.agent_id) ??
    catalog.find((a) => a.id === row.agent_id);
  const published = catalog.find(
    (a) => row.model_name && a.published_model?.model === row.model_name,
  )?.published_model;
  const recordedModel = row.model_name
    ? { id: row.model_name, providerID: published?.provider ?? "agenticos" }
    : defaultModel;
  const tools = (row.tool_calls ?? []).map(
    (call): SessionMessageAssistantTool => {
      const created = Date.parse(call.started_at);
      const input = call.args;
      const state: SessionMessageAssistantTool["state"] =
        call.status === "completed"
          ? {
              status: "completed",
              input,
              content: [{ type: "text", text: call.result ?? "" }],
            }
          : call.status === "failed"
            ? {
                status: "error",
                input,
                error: {
                  type: "agenticos.tool",
                  message: call.result || "Tool call failed.",
                },
              }
            : { status: "running", input, metadata: {} };
      return {
        type: "tool",
        id: call.tool_call_id,
        name: call.tool_name,
        time: {
          created,
          completed: call.completed_at
            ? Date.parse(call.completed_at)
            : undefined,
        },
        state,
      };
    },
  );
  return {
    id,
    time: { ...time, completed: time.created },
    type: "assistant",
    agent: actor?.name ?? "AgenticOS",
    model: recordedModel,
    content: [
      ...(row.thinking
        ? [{ type: "reasoning" as const, text: row.thinking }]
        : []),
      ...tools,
      { type: "text", text: row.content },
    ],
    finish: row.run_status === "failed" ? "error" : "stop",
    error: row.run_error
      ? { type: "agenticos.run", message: row.run_error }
      : undefined,
    cost: row.cost_usd ? Number(row.cost_usd) : undefined,
    tokens:
      row.input_tokens != null && row.output_tokens != null
        ? { ...tokens(), input: row.input_tokens, output: row.output_tokens }
        : undefined,
  };
}
