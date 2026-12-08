import { socketUrl } from "./model.ts";

export interface TurnRequest {
  organizationId: string;
  agentId: string;
  conversationId: string | null;
  prompt: string;
  clientId: string;
}

export type TurnEvent =
  | { type: "created"; id: string }
  | { type: "accepted"; id: string }
  | { type: "saved"; id: string }
  | { type: "delta" | "output" | "activity" | "error"; text: string }
  | { type: "interaction" | "open" | "ready" }
  | { type: "complete"; stopped: boolean };

export function readFrame(raw: string): TurnEvent | null {
  const frame: unknown = JSON.parse(raw);
  if (!frame || typeof frame !== "object" || !("type" in frame)) return null;
  const data =
    "data" in frame && frame.data && typeof frame.data === "object"
      ? frame.data
      : {};
  switch (frame.type) {
    case "conversation_created":
      return "conversation_id" in data &&
        typeof data.conversation_id === "string"
        ? { type: "created", id: data.conversation_id }
        : null;
    case "user_prompt":
    case "message_saved":
      return "message_id" in data && typeof data.message_id === "string"
        ? {
            type: frame.type === "user_prompt" ? "accepted" : "saved",
            id: data.message_id,
          }
        : null;
    case "text_delta":
      return "content" in data && typeof data.content === "string"
        ? { type: "delta", text: data.content }
        : null;
    case "final_result":
      return "output" in data && typeof data.output === "string"
        ? { type: "output", text: data.output }
        : null;
    case "tool_call":
      return "tool_name" in data && typeof data.tool_name === "string"
        ? { type: "activity", text: data.tool_name }
        : null;
    case "tool_approval_required":
    case "user_question_required":
    case "connect_account":
    case "computer_access":
    case "model_setup_required":
      return { type: "interaction" };
    case "complete":
      return {
        type: "complete",
        stopped: "stopped" in data && data.stopped === true,
      };
    case "session_ready":
      return { type: "ready" };
    case "error":
      return {
        type: "error",
        text:
          "message" in data &&
          typeof data.message === "string" &&
          data.message.trim()
            ? data.message
            : "The agent could not complete this turn.",
      };
    default:
      return null;
  }
}

/** A turn uses its own authenticated socket. It is never resent after a disconnect. */
export function openTurn(
  endpoint: string,
  token: string,
  request: TurnRequest,
  onEvent: (event: TurnEvent) => void,
) {
  const socket = new WebSocket(socketUrl(endpoint, request.organizationId), [
    "access_token." + token,
    "chat",
  ]);
  let closed = false;
  const timeout = window.setTimeout(() => {
    if (socket.readyState === WebSocket.CONNECTING) {
      close();
      onEvent({
        type: "error",
        text: "The chat service did not connect. Try again.",
      });
    }
  }, 15000);
  function close() {
    closed = true;
    window.clearTimeout(timeout);
    socket.close();
  }
  socket.onopen = () => {
    window.clearTimeout(timeout);
    if (closed) return;
    socket.send(
      JSON.stringify({
        message: request.prompt,
        agent_id: request.agentId,
        conversation_id: request.conversationId,
        client_message_id: request.clientId,
        allow_setup_reply: true,
      }),
    );
    onEvent({ type: "open" });
  };
  socket.onmessage = ({ data }) => {
    if (closed || typeof data !== "string") return;
    try {
      const event = readFrame(data);
      if (event) onEvent(event);
    } catch {
      close();
      onEvent({
        type: "error",
        text: "An unreadable response interrupted the connection.",
      });
    }
  };
  socket.onclose = ({ code }) => {
    window.clearTimeout(timeout);
    if (!closed)
      onEvent({
        type: "error",
        text:
          code === 4001 || code === 4003
            ? "The chat connection was refused. Check your session and workspace access."
            : "The connection closed. Open the conversation again to check its saved history.",
      });
  };
  return {
    close,
    stop() {
      if (socket.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify({ type: "stop" }));
      return true;
    },
  };
}
