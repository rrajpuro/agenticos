import type { ModelRef, ProviderInfo } from "@opencode/client/promise";
import {
  ApiFailure,
  openSession,
  type Session,
  type Page,
  uuid,
} from "./session";
import {
  agent,
  conversationId,
  globalProject,
  message,
  model,
  modelRef,
  openCodeSessionId,
  project,
  projectDirectory,
  projectId,
  rootDirectory,
  sessionInfo,
  type AgentRow,
  type Conversation,
  type Message,
  type ProjectRow,
} from "./mapping";
import { ChatTurns, EventStream } from "./events";
export { openCodeSessionId, conversationId, projectDirectory } from "./mapping";

function integer(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0)
    throw new ApiFailure(400, "Invalid pagination.");
  return Math.min(number, max);
}

export async function createAgenticOSAdapter() {
  return buildAdapter(await openSession());
}
export type AgenticOSAdapter = ReturnType<typeof buildAdapter>;

/** The OpenCode client gets a private, same-origin endpoint per user and tenant.
 * Only the explicitly mapped methods below can reach the AgenticOS BFF. */
export function buildAdapter(session: Session) {
  const serverUrl = new URL(
    "/opencode/runtime/" + session.user.id + "/" + session.organization.id,
    location.origin,
  ).href;
  const events = new EventStream();
  const turns = new ChatTurns(session, events);
  const selections = new Map<string, string>();
  const reservations = new Map<string, Conversation>();
  let catalog: Promise<AgentRow[]> | undefined;
  let perms: Promise<string[]> | undefined;

  function permissions() {
    return (perms ??= session
      .api<{ permissions: { permission: string; scope: string }[] }>(
        "/me/permissions",
      )
      .then((r) =>
        r.permissions
          .filter((p) => p.scope !== "none")
          .map((p) => p.permission),
      )
      .catch((error) => {
        perms = undefined;
        throw error;
      }));
  }
  async function all<T>(path: string) {
    const items: T[] = [];
    for (;;) {
      const params = new URLSearchParams({
        skip: String(items.length),
        limit: "100",
      });
      const page = await session.api<Page<T>>(
        path + (path.includes("?") ? "&" : "?") + params,
      );
      items.push(...page.items);
      if (items.length >= page.total || !page.items.length) return items;
    }
  }
  function agents() {
    return (catalog ??= all<AgentRow>("/agents?kind=agent")
      .then((rows) =>
        rows.filter((row) => row.can_run && row.status === "published"),
      )
      .catch((error) => {
        catalog = undefined;
        throw error;
      }));
  }
  async function projectList() {
    const workspace = {
      id: globalProject,
      canonical: rootDirectory,
      name: session.organization.name,
      time: { created: 0, updated: 0, active: 0 },
      sandboxes: [],
    };
    if (!(await permissions()).includes("projects:view")) return [workspace];
    return [workspace, ...(await all<ProjectRow>("/projects")).map(project)];
  }
  async function selectedAgent(info: Conversation) {
    const rows = await agents();
    const remembered = selections.get(info.id);
    return (
      rows.find((a) => a.slug === remembered) ??
      rows.find((a) => a.id === info.agents?.[0]?.id) ??
      rows[0]
    );
  }
  function metadata(id: string) {
    return session.api<Conversation>("/conversations/" + id + "/metadata");
  }
  async function sessions(query: URLSearchParams) {
    if (query.get("parentID") && query.get("parentID") !== "null")
      return { data: [], cursor: {} };
    const limit = integer(query.get("limit"), 50, 100) || 50,
      skip = integer(query.get("cursor"), 0, Number.MAX_SAFE_INTEGER);
    const filter = query.get("project");
    const dir = query.get("directory");
    const pid = dir ? projectId(dir) : filter === globalProject ? null : filter;
    if (pid && !uuid.test(pid)) throw new ApiFailure(404, "Unknown project.");
    const args = new URLSearchParams({
      limit: String(limit),
      skip: String(skip),
      hide_api: "true",
      favourites_first: "false",
      sort_dir: query.get("order") === "asc" ? "asc" : "desc",
    });
    if (query.get("archived") === "true") args.set("archived_only", "true");
    if (query.get("search")) args.set("search", query.get("search")!);
    if (pid) args.set("project_id", pid);
    else if (dir || filter) args.set("project_scope", "exclude");
    const rows = await session.api<Page<Conversation>>(
      "/conversations?" + args,
    );
    return {
      data: rows.items.map((row) => sessionInfo(row)),
      cursor: {
        next:
          skip + rows.items.length < rows.total
            ? String(skip + rows.items.length)
            : null,
      },
    };
  }
  async function history(id: string, query: URLSearchParams) {
    const limit = integer(query.get("limit"), 50, 100) || 50;
    const args = new URLSearchParams({
      latest: "true",
      limit: String(Math.min(limit + 1, 101)),
    });
    const cursor = query.get("cursor");
    if (cursor) {
      if (!uuid.test(cursor))
        throw new ApiFailure(400, "Invalid message cursor.");
      args.set("before", cursor);
    }
    const [result, conversation, catalog] = await Promise.all([
      session.api<Page<Message>>("/conversations/" + id + "/messages?" + args),
      metadata(id),
      agents(),
    ]);
    const rows = result.items.slice(-limit),
      older = result.items.length > limit && rows[0] ? rows[0].id : null;
    return {
      data: rows
        .map((row) => message(row, conversation.agents, catalog))
        .reverse(),
      cursor: { previous: null, next: older },
    };
  }
  const prepareSession = async (directory: string, title: string) => {
    const pid = projectId(directory);
    const row = await session.api<Conversation>("/conversations", {
      method: "POST",
      body: JSON.stringify({
        title: title.trim().slice(0, 255) || undefined,
        project_id: pid,
      }),
    });
    reservations.set(row.id, row);
    return openCodeSessionId(row.id);
  };
  async function bind(id: string, slug: unknown): Promise<AgentRow> {
    const row = (await agents()).find((a) => a.slug === slug || a.id === slug);
    if (!row)
      throw new ApiFailure(
        403,
        "This agent is not available in the current workspace.",
      );
    selections.set(id, row.slug);
    return row;
  }
  const located = (directory: string, data: unknown) => ({
    location: { directory },
    data,
  });
  const unsupported = () => {
    throw new ApiFailure(
      400,
      "This operation is unavailable in AgenticOS chat. Open Settings or Classic for more options.",
    );
  };
  async function route(request: Request) {
    const url = new URL(request.url);
    if (!request.url.startsWith(serverUrl + "/api/")) return unsupported();
    const path = url.pathname.slice(new URL(serverUrl).pathname.length + 4),
      q = url.searchParams;
    const verb = request.method,
      get = verb === "GET",
      post = verb === "POST";
    const input = !get && request.body ? await request.json() : {};
    const dir = q.get("location[directory]") ?? rootDirectory;
    const projectForDir = () => projectId(dir) ?? globalProject;
    const signal = AbortSignal.any([session.signal, request.signal]);
    if (get && path === "/info")
      return {
        version: "2.5.0",
        pid: 0,
        hostname: session.organization.name,
        urls: [serverUrl],
        paths: { tmp: "" },
        capabilities: { persistentPty: false },
      };
    if (get && path === "/event") return events.response(signal);
    if (get && path === "/project") return projectList();
    if (get && path.startsWith("/project/")) {
      const id = path.slice(9);
      const found = (await projectList()).find((row) => row.id === id);
      if (!found) throw new ApiFailure(404, "Project not found.");
      return found;
    }
    if (get && path === "/location")
      return {
        directory: dir,
        project: { id: projectForDir(), directory: dir, canonical: dir },
      };
    if (get && path === "/worktree") {
      const id = q.get("projectID");
      if (!id || id === globalProject) return [{ directory: rootDirectory }];
      return [{ directory: projectDirectory(id) }];
    }
    if (get && path === "/agent")
      return located(dir, (await agents()).map(agent));
    if (
      get &&
      (path === "/model" || path === "/model/default" || path === "/provider")
    ) {
      const models = [
        ...new Map(
          (await agents()).map((row) => [
            modelRef(row).providerID + "/" + modelRef(row).id,
            model(row),
          ]),
        ).values(),
      ];
      if (path === "/model/default") return located(dir, models[0] ?? null);
      if (path === "/model") return located(dir, models);
      const providers: ProviderInfo[] = [
        ...new Set(models.map((row) => row.providerID)),
      ].map((id) => ({ id, name: id, package: "", activation: "enabled" }));
      return located(dir, providers);
    }
    if (get && path === "/session/active") return { data: turns.active() };
    if (get && path === "/session") return sessions(q);
    if (post && path === "/session") {
      const id = conversationId(
        input.id ??
          (await prepareSession(
            input.location?.directory ?? rootDirectory,
            input.title ?? "",
          )),
      );
      const existing = reservations.get(id);
      if (!existing)
        throw new ApiFailure(409, "This draft is no longer available.");
      const selected = input.agent
        ? await bind(id, input.agent)
        : await selectedAgent(existing);
      const info = sessionInfo(existing, selected);
      reservations.delete(id);
      events.publish(
        "session.created",
        {
          sessionID: info.id,
          projectID: info.projectID,
          location: info.location,
          slug: id,
          version: "2.5.0",
          title: info.title,
          agent: info.agent,
          model: info.model,
        },
        info,
      );
      return { data: info };
    }
    if (path.startsWith("/session/")) {
      const [sid, action, extra] = path.slice(9).split("/");
      const id = conversationId(sid!);
      if (get && action === "message" && !extra) return history(id, q);
      if (get && action === "message" && extra) {
        if (!uuid.test(extra.replace(/^msg_/, ""))) return unsupported();
        const rows = await history(id, new URLSearchParams({ limit: "100" }));
        const found = rows.data.find((row) => row.id === extra);
        if (!found) throw new ApiFailure(404, "Message not available.");
        return { data: found };
      }
      if (get && !action) {
        const row = await metadata(id);
        return { data: sessionInfo(row, await selectedAgent(row)) };
      }
      if (get && ["diff", "inbox", "form", "permission"].includes(action ?? ""))
        return { data: [] };
      if (post && action === "view") {
        await session.api("/conversations/" + id + "/read", {
          method: "POST",
          body: "{}",
        });
        return new Response(null, { status: 204 });
      }
      if (post && action === "agent") {
        await bind(id, input.agent);
        return new Response(null, { status: 204 });
      }
      if (post && action === "model") {
        const row = await metadata(id),
          a = await selectedAgent(row),
          expected = modelRef(a);
        const ref: ModelRef = input.model;
        if (ref?.id !== expected.id || ref?.providerID !== expected.providerID)
          return unsupported();
        return new Response(null, { status: 204 });
      }
      if (post && action === "prompt") {
        if (
          input.files?.length ||
          input.agents?.length ||
          input.skills?.length ||
          !input.text?.trim()
        )
          return unsupported();
        const row = await metadata(id);
        if (
          row.is_archived ||
          row.origin === "routine" ||
          (!row.project_id &&
            row.user_id !== session.user.id &&
            row.share_permission !== "edit")
        )
          throw new ApiFailure(
            403,
            "This conversation is read-only in AgenticOS.",
          );
        const a = await selectedAgent(row);
        if (!a)
          throw new ApiFailure(
            403,
            "No runnable agent is available for this workspace.",
          );
        return {
          data: await turns.send(
            sessionInfo(row, a),
            a,
            input.text,
            input.id ?? "msg_" + crypto.randomUUID(),
          ),
        };
      }
      if (post && action === "interrupt")
        return { interrupted: turns.stop(openCodeSessionId(id)) };
    }
    if (
      get &&
      [
        "/command",
        "/skill",
        "/plugin",
        "/shell",
        "/integration",
        "/mcp",
        "/permission/request",
        "/vcs/status",
      ].includes(path)
    )
      return located(dir, []);
    if (get && path === "/vcs") return located(dir, { branch: {} });
    if (get && path === "/experimental/flag") return located(dir, {});
    if (get && path === "/permission/saved") return { data: [] };
    if (
      get &&
      [
        "/config",
        "/config/shell",
        "/experimental/job",
        "/experimental/automation",
      ].includes(path)
    )
      return [];
    return unsupported();
  }
  const adapterFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    try {
      session.signal.throwIfAborted();
      const data = await route(request);
      session.signal.throwIfAborted();
      return data instanceof Response
        ? data
        : Response.json(data, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      if (session.signal.aborted || request.signal.aborted) throw error;
      const status = error instanceof ApiFailure ? error.status : 500;
      return Response.json(
        {
          _tag: "AgenticOSError",
          message:
            error instanceof Error
              ? error.message
              : "AgenticOS request failed.",
        },
        { status },
      );
    }
  };
  return {
    fetch: Object.assign(adapterFetch, globalThis.fetch),
    serverUrl,
    user: session.user,
    organization: session.organization,
    organizations: session.organizations,
    switchOrganization: session.switchOrganization,
    projectDirectory,
    prepareSession,
    dispose: session.dispose,
  };
}
