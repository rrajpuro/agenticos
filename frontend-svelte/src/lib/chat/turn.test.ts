import { errorText } from "../http.ts";
import { afterEach, expect, it, mock } from "bun:test";
import {
  chatListPath,
  historyPath,
  sessionDay,
  socketUrl,
} from "./model.ts";
import { openTurn, readFrame, type TurnEvent } from "./turn.ts";

it("scopes a socket to the chosen tenant without a token in its URL", () => {
  expect(socketUrl("wss://example.test/", "org 1")).toBe(
    "wss://example.test/api/v1/ws/agent?organization_id=org+1",
  );
  expect(() => socketUrl("https://example.test", "org")).toThrow();
});

it("uses server search and chronological pages, including older messages", () => {
  const params = new URL(chatListPath("two words", 40), "https://example.test")
    .searchParams;
  expect(params.get("search")).toBe("two words");
  expect(params.get("skip")).toBe("40");
  expect(historyPath("a/b", "message")).toBe(
    "/conversations/a%2Fb/messages?latest=true&limit=100&before=message",
  );
  expect(
    sessionDay(
      { id: "1", created_at: "2024-06-01T10:00:00" },
      new Date("2024-06-02T10:00:00"),
    ),
  ).toBe("Yesterday");
});

it("distinguishes streaming, run finalization, and the server becoming available again", () => {
  const frame = (type: string, data: object = {}) =>
    readFrame(JSON.stringify({ type, data }));
  expect(frame("conversation_created", { conversation_id: "new" })).toEqual({
    type: "created",
    id: "new",
  });
  expect(frame("user_prompt", { message_id: "u" })).toEqual({
    type: "accepted",
    id: "u",
  });
  expect(frame("message_saved", { message_id: "a" })).toEqual({
    type: "saved",
    id: "a",
  });
  expect(frame("text_delta", { content: "Hello" })).toEqual({
    type: "delta",
    text: "Hello",
  });
  expect(frame("final_result", { output: "Hello there" })).toEqual({
    type: "output",
    text: "Hello there",
  });
  expect(frame("tool_call", { tool_name: "search" })).toEqual({
    type: "activity",
    text: "search",
  });
  expect(frame("user_question_required")).toEqual({ type: "interaction" });
  expect(frame("complete", { stopped: true })).toEqual({
    type: "complete",
    stopped: true,
  });
  expect(frame("session_ready")).toEqual({ type: "ready" });
  expect(frame("error", { message: "Access denied" })).toEqual({
    type: "error",
    text: "Access denied",
  });
  expect(frame("error", { message: "" })).toEqual({
    type: "error",
    text: "The agent could not complete this turn.",
  });
  expect(errorText(new DOMException("", "TimeoutError"))).toContain(
    "try again",
  );
  expect(frame("text_delta", { content: 3 })).toBeNull();
  expect(frame("unhandled")).toBeNull();
});

const OriginalSocket = globalThis.WebSocket;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
afterEach(() => {
  Object.defineProperty(globalThis, "WebSocket", {
    value: OriginalSocket,
    configurable: true,
    writable: true,
  });
  if (originalWindow)
    Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
  mock.restore();
});

it("submits once on open, sends Stop on the same socket, and never replays after disconnect", () => {
  let instance: FakeSocket;
  class FakeSocket {
    static OPEN = 1;
    readyState = 1;
    send = mock((data: string) => data);
    close = mock();
    onopen?: () => void;
    onclose?: (event: { code: number }) => void;
    constructor(
      public url: string,
      public protocols: string[],
    ) {
      instance = this;
    }
  }
  Object.defineProperty(globalThis, "WebSocket", {
    value: FakeSocket,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: globalThis,
    configurable: true,
  });
  const events: TurnEvent[] = [];
  const handle = openTurn(
    "ws://local.test",
    "test-token",
    {
      organizationId: "org",
      agentId: "agent",
      conversationId: "chat",
      clientId: "c",
      prompt: "Hello",
    },
    (event) => events.push(event),
  );
  instance!.onopen?.();
  expect(instance!.protocols).toEqual(["access_token.test-token", "chat"]);
  expect(JSON.parse(instance!.send.mock.calls[0]![0])).toEqual({
    message: "Hello",
    agent_id: "agent",
    conversation_id: "chat",
    client_message_id: "c",
    allow_setup_reply: true,
  });
  expect(handle.stop()).toBeTrue();
  expect(JSON.parse(instance!.send.mock.calls[1]![0])).toEqual({
    type: "stop",
  });
  instance!.onclose?.({ code: 1006 });
  expect(events.at(-1)?.type).toBe("error");
  expect(instance!.send).toHaveBeenCalledTimes(2);
});
