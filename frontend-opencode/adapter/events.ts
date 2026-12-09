import type {
  OpenCodeEvent,
  SessionInboxUser,
  SessionInfo,
} from "@opencode/client/promise";
import { ApiFailure, type Session } from "./session";
import { conversationId, modelRef, tokens, type AgentRow } from "./mapping";

type EventData<T extends OpenCodeEvent["type"]> = Extract<
  OpenCodeEvent,
  { type: T }
>["data"];
export class EventStream {
  private sinks = new Set<ReadableStreamDefaultController<Uint8Array>>();
  private seq = 0;
  private encode = new TextEncoder();
  publish<T extends OpenCodeEvent["type"]>(
    type: T,
    data: EventData<T>,
    info?: SessionInfo,
  ) {
    const event = {
      type,
      data,
      id: "evt_" + crypto.randomUUID(),
      created: Date.now(),
      location: info?.location,
      ...(info
        ? { durable: { aggregateID: info.id, seq: ++this.seq, version: 1 } }
        : {}),
    };
    const bytes = this.encode.encode("data: " + JSON.stringify(event) + "\n\n");
    for (const sink of this.sinks) sink.enqueue(bytes);
  }
  response(signal: AbortSignal) {
    let release: (() => void) | undefined;
    const body = new ReadableStream<Uint8Array>({
      start: (sink) => {
        this.sinks.add(sink);
        sink.enqueue(
          this.encode.encode(
            "data: " +
              JSON.stringify({
                type: "server.connected",
                id: "evt_" + crypto.randomUUID(),
                data: {},
              }) +
              "\n\n",
          ),
        );
        const timer = setInterval(
          () => sink.enqueue(this.encode.encode(": heartbeat\n\n")),
          10000,
        );
        release = () => {
          clearInterval(timer);
          this.sinks.delete(sink);
          signal.removeEventListener("abort", abort);
        };
        const abort = () => {
          release?.();
          sink.close();
        };
        if (signal.aborted) abort();
        else signal.addEventListener("abort", abort, { once: true });
      },
      cancel: () => release?.(),
    });
    return new Response(body, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
      },
    });
  }
}

export function chatEndpoint(endpoint: string, organization: string) {
  const url = new URL(endpoint);
  if (!["ws:", "wss:"].includes(url.protocol) || url.username || url.password)
    throw new Error("Invalid chat endpoint.");
  url.pathname = url.pathname.replace(/\/$/, "") + "/api/v1/ws/agent";
  url.search = new URLSearchParams({
    organization_id: organization,
  }).toString();
  url.hash = "";
  return url.href;
}

export class ChatTurns {
  private sockets = new Map<string, WebSocket>();
  // The native composer retries admission. One submitted ID always denotes the
  // same attempt, including disconnects with an uncertain server outcome.
  private admissions = new Map<string, Promise<SessionInboxUser>>();
  constructor(
    private session: Session,
    private events: EventStream,
  ) {
    session.signal.addEventListener(
      "abort",
      () => {
        for (const ws of this.sockets.values()) ws.close();
        this.admissions.clear();
      },
      { once: true },
    );
  }
  active() {
    return Object.fromEntries(
      [...this.sockets.keys()].map((id) => [id, { type: "running" }]),
    );
  }
  stop(id: string) {
    const ws = this.sockets.get(id);
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: "stop" }));
    return true;
  }
  send(
    info: SessionInfo,
    agent: AgentRow,
    text: string,
    id: string,
  ): Promise<SessionInboxUser> {
    const key = info.id + ":" + id;
    const existing = this.admissions.get(key);
    if (existing) return existing;
    if (this.sockets.has(info.id))
      throw new ApiFailure(409, "Wait for the current turn to finish.");
    const attempt = this.start(info, agent, text, id);
    this.admissions.set(key, attempt);
    return attempt;
  }
  private async start(
    info: SessionInfo,
    agent: AgentRow,
    text: string,
    id: string,
  ): Promise<SessionInboxUser> {
    const [config, token] = await Promise.all([
      this.session.api<{ ws_url: string }>("/public/endpoints"),
      this.session.token(),
    ]);
    this.session.signal.throwIfAborted();
    if (this.sockets.has(info.id))
      throw new ApiFailure(409, "Another turn is running.");
    const ws = new WebSocket(
      chatEndpoint(config.ws_url, this.session.organization.id),
      ["access_token." + token, "chat"],
    );
    this.sockets.set(info.id, ws);
    const item: SessionInboxUser = {
      id,
      sessionID: info.id,
      time: { created: Date.now() },
      type: "user",
      payload: { text },
      delivery: "steer",
    };
    const ack = Promise.withResolvers<SessionInboxUser>();
    const assistantMessageID = "msg_" + crypto.randomUUID();
    const msg = { sessionID: info.id, assistantMessageID };
    const part = { ...msg, ordinal: 0 };
    let opened = false,
      started = false,
      settled = false,
      answer = "";
    const begin = () => {
      if (started) return;
      started = true;
      this.events.publish(
        "session.inbox.enqueued",
        {
          sessionID: info.id,
          inboxID: id,
          item: { type: "user", payload: { text }, delivery: "steer" },
        },
        info,
      );
      this.events.publish(
        "session.inbox.delivered",
        { sessionID: info.id, inboxID: id },
        info,
      );
      this.events.publish(
        "session.execution.started",
        { sessionID: info.id },
        info,
      );
      this.events.publish(
        "session.step.started",
        {
          ...msg,
          agent: agent.name,
          model: modelRef(agent),
          started: Date.now(),
        },
        info,
      );
      this.events.publish("session.text.started", part, info);
      ack.resolve(item);
    };
    const finish = (failure?: string, stopped = false) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      this.sockets.delete(info.id);
      if (!started && failure) ack.reject(new ApiFailure(400, failure));
      if (started) {
        this.events.publish(
          "session.text.ended",
          { ...part, text: answer },
          info,
        );
        if (failure) {
          const error = { type: "agenticos.run", message: failure };
          this.events.publish("session.step.failed", { ...msg, error }, info);
          this.events.publish(
            "session.execution.failed",
            { sessionID: info.id, error },
            info,
          );
        } else {
          this.events.publish(
            "session.step.ended",
            { ...msg, finish: "stop", cost: 0, tokens: tokens() },
            info,
          );
          if (stopped)
            this.events.publish(
              "session.execution.interrupted",
              { sessionID: info.id, reason: "user" },
              info,
            );
          else
            this.events.publish(
              "session.execution.succeeded",
              { sessionID: info.id },
              info,
            );
        }
        this.events.publish("session.idle", { sessionID: info.id }, info);
      }
      ws.close();
    };
    const timer = setTimeout(() => {
      if (!started)
        finish(
          "The chat did not acknowledge this message. Check its history before retrying.",
        );
    }, 30000);
    ws.onopen = () => {
      if (this.session.signal.aborted) return finish("Workspace changed.");
      opened = true;
      ws.send(
        JSON.stringify({
          message: text,
          agent_id: agent.id,
          conversation_id: conversationId(info.id),
          client_message_id: id,
          allow_setup_reply: true,
        }),
      );
    };
    ws.onmessage = ({ data: raw }) => {
      if (settled || this.session.signal.aborted || typeof raw !== "string")
        return;
      let frame;
      try {
        frame = JSON.parse(raw);
      } catch {
        return finish("Unreadable chat response.");
      }
      const data = frame.data ?? {};
      switch (frame.type) {
        case "user_prompt":
          begin();
          break;
        case "text_delta":
          if (typeof data.content === "string") {
            begin();
            answer += data.content;
            this.events.publish(
              "session.text.delta",
              { ...part, delta: data.content },
              info,
            );
          }
          break;
        case "final_result":
          if (typeof data.output === "string") {
            begin();
            if (!answer)
              this.events.publish(
                "session.text.delta",
                { ...part, delta: data.output },
                info,
              );
            answer = data.output;
          }
          break;
        case "complete":
          begin();
          finish(undefined, data.stopped === true);
          break;
        case "error":
          finish(
            typeof data.message === "string"
              ? data.message
              : "AgenticOS could not complete this turn.",
          );
          break;
        case "tool_approval_required":
        case "user_question_required":
        case "computer_access":
        case "connect_account":
          begin();
          finish(
            "This action requires Classic. Open the conversation in Classic to review its status.",
          );
          break;
      }
    };
    ws.onclose = () =>
      finish(
        opened
          ? "Connection interrupted. Check conversation history before retrying."
          : "Could not connect to the chat service.",
      );
    ws.onerror = () => finish("Could not connect to the chat service.");
    return ack.promise;
  }
}
