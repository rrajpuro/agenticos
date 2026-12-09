import { afterEach, expect, test } from "bun:test";
import { buildAdapter, openCodeSessionId, projectDirectory } from "../adapter";
import { message } from "../adapter/mapping";
import { chatEndpoint } from "../adapter/events";
import { storedWorkspace, type Session } from "../adapter/session";

const id = "ee6a5850-a371-497a-b3a4-fff2e35b817a";
const project = "cff2ed2d-a7a7-4bf6-84f5-44dbf81ac8c5";
const workspace = { id: "tenant-one", name: "Engineering" };
const agent = {
  id: "agent-uuid",
  slug: "helper",
  name: "Helper",
  status: "published",
  can_run: true,
};
const chat = {
  id,
  project_id: project,
  title: "A conversation",
  created_at: "2026-01-01T00:00:00Z",
  user_id: "member",
};
const originalLocation = Object.getOwnPropertyDescriptor(
  globalThis,
  "location",
);
const originalSocket = globalThis.WebSocket;
afterEach(() => {
  if (originalLocation)
    Object.defineProperty(globalThis, "location", originalLocation);
  else Reflect.deleteProperty(globalThis, "location");
  globalThis.WebSocket = originalSocket;
});
function setup(response: (url: URL, init?: RequestInit) => unknown) {
  Object.defineProperty(globalThis, "location", {
    value: new URL("https://agenticos.example/opencode/"),
    configurable: true,
  });
  const abort = new AbortController();
  const calls: string[] = [];
  const session: Session = {
    organization: workspace,
    organizations: [workspace],
    user: { id: "member", name: "Member" },
    async api<T>(path: string, init?: RequestInit): Promise<T> {
      calls.push(path);
      return (await response(
        new URL(path, "https://agenticos.example"),
        init,
      )) as T;
    },
    token: async () => "ephemeral-test",
    dispose: () => abort.abort(),
    switchOrganization: () => {},
    signal: abort.signal,
  };
  const adapter = buildAdapter(session);
  const request = (path: string, init?: RequestInit) =>
    adapter.fetch(adapter.serverUrl + "/api" + path, init);
  return { adapter, request, calls };
}
function ok(url: URL) {
  if (url.pathname === "/me/permissions")
    return { permissions: [{ permission: "projects:view", scope: "all" }] };
  if (url.pathname === "/projects")
    return {
      items: [{ id: project, name: "Product", created_at: chat.created_at }],
      total: 1,
    };
  if (url.pathname === "/agents") return { items: [agent], total: 1 };
  if (url.pathname === "/conversations/" + id + "/metadata") return chat;
  if (url.pathname === "/public/endpoints")
    return { ws_url: "wss://socket.example" };
  throw new Error("Unexpected API request " + url.pathname);
}
test("the native sidebar gets permitted projects, top-level sessions and a scoped session detail", async () => {
  const { adapter, request, calls } = setup((url) => {
    if (url.pathname === "/conversations") {
      expect(url.searchParams.get("project_id")).toBe(project);
      return { items: [chat], total: 1 };
    }
    return ok(url);
  });
  const projects = await (await request("/project")).json();
  expect(projects.map((p: { name: string }) => p.name)).toEqual([
    "Engineering",
    "Product",
  ]);
  const list = await (
    await request("/session?parentID=null&project=" + project)
  ).json();
  expect(list.data[0].id).toBe(openCodeSessionId(id));
  expect(
    (await (await request("/session/" + openCodeSessionId(id))).json()).data
      .title,
  ).toBe(chat.title);
  expect(await (await request("/session/active")).json()).toEqual({ data: {} });
  const before = calls.length;
  expect((await request("/shell", { method: "POST", body: "{}" })).ok).toBe(
    false,
  );
  expect(
    (await adapter.fetch("https://unrelated.example/api/session")).ok,
  ).toBe(false);
  expect(calls).toHaveLength(before);
});
test("scope none hides projects, old workspace-backed reads cannot publish after disposal", async () => {
  const pending = Promise.withResolvers<unknown>();
  const { adapter, request, calls } = setup((url) =>
    url.pathname === "/me/permissions"
      ? { permissions: [{ permission: "projects:view", scope: "none" }] }
      : pending.promise,
  );
  expect(await (await request("/project")).json()).toHaveLength(1);
  expect(calls).not.toContain("/projects");
  const result = request("/session");
  adapter.dispose();
  pending.resolve({ items: [chat], total: 1 });
  await expect(result).rejects.toThrow();
  expect(storedWorkspace('{"state":{"activeOrgId":"abc"}}')).toBe("abc");
  expect(storedWorkspace("malformed")).toBeUndefined();
});
test("history meets OpenCode's newest-first cursor contract while preserving prompt identity", async () => {
  const older = "66690758-920a-4789-9338-4fa5ddfcee64";
  const user = "9caeec18-5f33-489a-8259-68aa47395f3f";
  const { request } = setup((url) => {
    if (!url.pathname.endsWith("/messages")) return ok(url);
    expect(url.searchParams.get("latest")).toBe("true");
    const row = (id: string, role: string, content: string) => ({
      id,
      role,
      content,
      created_at: chat.created_at,
    });
    if (url.searchParams.get("before")) {
      expect(url.searchParams.get("before")).toBe(user);
      return { items: [row(older, "assistant", "prior")], total: 3 };
    }
    return {
      items: [
        row(older, "assistant", "prior"),
        { ...row(user, "user", "hello"), client_message_id: "msg_sent" },
        row(id, "assistant", "reply"),
      ],
      total: 3,
    };
  });
  const path = "/session/" + openCodeSessionId(id) + "/message";
  const first = await (await request(path + "?order=desc&limit=2")).json();
  expect(first.data.map((item: { id: string }) => item.id)).toEqual([
    "msg_" + id,
    "msg_sent",
  ]);
  const previous = await (
    await request(path + "?cursor=" + first.cursor.next)
  ).json();
  expect(previous.data[0].content[0].text).toBe("prior");
  expect(previous.cursor.next).toBeNull();
});
test("reserve a real backend UUID once and bind native session.create to that row", async () => {
  let creates = 0;
  const { adapter, request } = setup((url, init) => {
    if (url.pathname === "/conversations" && init?.method === "POST") {
      creates++;
      expect(JSON.parse(String(init.body))).toEqual({
        project_id: project,
        title: "New chat",
      });
      return chat;
    }
    return ok(url);
  });
  const sid = await adapter.prepareSession(
    projectDirectory(project),
    "New chat",
  );
  const result = await (
    await request("/session", {
      method: "POST",
      body: JSON.stringify({ id: sid, agent: "helper" }),
    })
  ).json();
  expect(result.data.id).toBe(sid);
  expect(creates).toBe(1);
  expect(result.data.location.directory).toBe(projectDirectory(project));
});
test("the same native prompt is only sent once, accepts real WS frames and surfaces the streamed answer", async () => {
  const sockets: {
    url: string;
    protocols: string[];
    send: (frame: string) => void;
    close: () => void;
    onopen?: () => void;
    onmessage?: (frame: { data: string }) => void;
  }[] = [];
  const sent: string[] = [];
  class FakeSocket {
    static OPEN = 1;
    readyState = 1;
    constructor(
      public url: string,
      public protocols: string[],
    ) {
      sockets.push(this);
    }
    send(frame: string) {
      sent.push(frame);
    }
    close() {}
  }
  Object.defineProperty(globalThis, "WebSocket", {
    value: FakeSocket,
    configurable: true,
    writable: true,
  });
  const { request, adapter } = setup(ok);
  const stream = (await request("/event")).body!.getReader();
  const path = "/session/" + openCodeSessionId(id) + "/prompt";
  const init = {
    method: "POST",
    body: JSON.stringify({ id: "msg_order", text: "hello" }),
  };
  const first = request(path, init);
  await Bun.sleep(5);
  expect(sockets).toHaveLength(1);
  const ws = sockets[0]!;
  expect(ws.protocols).toEqual(["access_token.ephemeral-test", "chat"]);
  expect(ws.url).toBe(
    "wss://socket.example/api/v1/ws/agent?organization_id=tenant-one",
  );
  ws.onopen!();
  const frame = (type: string, data: object) =>
    ws.onmessage!({ data: JSON.stringify({ type, data }) });
  frame("user_prompt", {});
  frame("text_delta", { content: "Pong" });
  frame("complete", {});
  expect((await (await first).json()).data.payload.text).toBe("hello");
  expect((await (await request(path, init)).json()).data.id).toBe("msg_order");
  expect(sent).toHaveLength(1);
  expect(JSON.parse(sent[0]!)).toMatchObject({
    agent_id: "agent-uuid",
    conversation_id: id,
    message: "hello",
  });
  const reader = new TextDecoder();
  let output = "";
  while (!output.includes("session.idle"))
    output += reader.decode((await stream.read()).value);
  expect(output).toContain('"delta":"Pong"');
  await stream.cancel();
  adapter.dispose();
});
test("reject read-only conversation writes and malformed directories and WebSocket origins", async () => {
  const { request } = setup((url) =>
    url.pathname.endsWith("/metadata")
      ? {
          ...chat,
          project_id: null,
          user_id: "another",
          share_permission: "view",
        }
      : ok(url),
  );
  const res = await request("/session/" + openCodeSessionId(id) + "/prompt", {
    method: "POST",
    body: JSON.stringify({ text: "denied" }),
  });
  expect(res.status).toBe(403);
  expect(() => projectDirectory("../other")).toThrow();
  expect(() => chatEndpoint("https://example.test", "x")).toThrow();
});
test("render stored tool evidence and server-provided failure text", () => {
  const saved = message({
    id,
    role: "assistant",
    created_at: chat.created_at,
    content: "",
    run_status: "failed",
    run_error: "Run interrupted",
    tool_calls: [
      {
        tool_call_id: "a",
        tool_name: "search",
        args: { page: 1 },
        result: "one page",
        status: "completed",
        started_at: chat.created_at,
      },
    ],
  });
  expect(saved).toMatchObject({
    type: "assistant",
    error: { message: "Run interrupted" },
    content: [
      {
        type: "tool",
        name: "search",
        state: {
          status: "completed",
          content: [{ type: "text", text: "one page" }],
        },
      },
      { type: "text", text: "" },
    ],
  });
});
// A checkout of the pin from build.sh is sufficient; the generated client is dependency-free.
const pinnedSource = process.env.OPENCODE_SOURCE;
test.skipIf(!pinnedSource)(
  "the shipped v2.5.0 SDK unwraps session, project, location and message responses",
  async () => {
    const { make } = (await import(
      pinnedSource + "/packages/client/src/promise/generated/client.ts"
    )) as {
      make: (options: { baseUrl: string; fetch: typeof fetch }) => {
        project: { list: () => Promise<{ id: string }[]> };
        session: {
          list: (input: {
            parentID: null;
            project: string;
          }) => Promise<{ data: { id: string }[] }>;
          get: (input: { sessionID: string }) => Promise<{ title: string }>;
          active: () => Promise<object>;
        };
        message: {
          list: (input: {
            sessionID: string;
            order: string;
          }) => Promise<{ data: { text: string }[] }>;
        };
        location: {
          get: (input: {
            location: { directory: string };
          }) => Promise<{ directory: string }>;
        };
      };
    };
    const { adapter } = setup((url) => {
      if (url.pathname === "/conversations") return { items: [chat], total: 1 };
      if (url.pathname.endsWith("/messages"))
        return {
          items: [
            {
              id,
              role: "user",
              content: "Native client",
              created_at: chat.created_at,
            },
          ],
          total: 1,
        };
      return ok(url);
    });
    const client = make({ baseUrl: adapter.serverUrl, fetch: adapter.fetch });
    const sid = openCodeSessionId(id);
    expect(await client.project.list()).toHaveLength(2);
    expect(
      (await client.session.list({ parentID: null, project })).data[0]!.id,
    ).toBe(sid);
    expect((await client.session.get({ sessionID: sid })).title).toBe(
      chat.title,
    );
    expect(await client.session.active()).toEqual({});
    expect(
      (
        await client.location.get({
          location: { directory: projectDirectory(project) },
        })
      ).directory,
    ).toBe(projectDirectory(project));
    expect(
      (await client.message.list({ sessionID: sid, order: "desc" })).data[0]!
        .text,
    ).toBe("Native client");
  },
);
