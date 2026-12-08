<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import {
    ArrowLeftRight,
    ArrowUpRight,
    ChevronRight,
    FolderClosed,
    Menu,
    Monitor,
    Moon,
    PanelLeftOpen,
    Sun,
    Terminal,
  } from "@lucide/svelte";
  import { api } from "#lib/api.ts";
  import { session } from "#lib/session.svelte.ts";
  import { classicHref, consoleHref } from "#lib/workspaces.ts";
  import SessionList from "#lib/chat/SessionList.svelte";
  import Composer from "#lib/chat/Composer.svelte";
  import Transcript from "#lib/chat/Transcript.svelte";
  import {
    correlationId,
    errorText,
    historyPath,
    type Agent,
    type Conversation,
    type Message,
    type PageResult,
  } from "#lib/chat/model.ts";
  import { openTurn, type TurnEvent } from "#lib/chat/turn.ts";

  interface LiveTurn {
    key: string;
    id: string | null;
    prompt: string;
    response: string;
    agent: string;
    userId: string;
    assistantId: string;
    activity: string;
    sent: boolean;
    stopped: boolean;
    interaction: boolean;
    error: string;
  }

  const selected = $derived(page.url.searchParams.get("id"));
  const classic = $derived(classicHref(selected));
  let agents = $state<Agent[]>([]);
  let agentId = $state("");
  let agentsError = $state("");
  let agentsLoading = $state(true);
  let messages = $state<Message[]>([]);
  let meta = $state<Conversation | null>(null);
  let historyError = $state("");
  let historyLoading = $state(false);
  let hasEarlier = $state(false);
  let loadingEarlier = $state(false);
  let draft = $state("");
  let submitError = $state("");
  let busy = $state(false);
  let stopping = $state(false);
  let live = $state<LiveTurn | null>(null);
  let narrow = $state(false);
  let navOpen = $state(true);
  let revision = $state(0);
  let theme = $state<"system" | "light" | "dark">("system");
  let scroller: HTMLDivElement;
  let dialog = $state<HTMLDialogElement>();
  let menuButton = $state<HTMLButtonElement>();
  let historyVersion = 0;
  let disposed = false;
  let autoFollow = true;
  let adopted = "";
  let connection: ReturnType<typeof openTurn> | undefined;
  const activeAgent = $derived(agents.find((a) => a.id === agentId));
  const shown = $derived(live && live.id === selected ? live : null);
  const empty = $derived(!selected && !shown);
  const readonly = $derived(
    meta?.is_archived ||
      meta?.share_permission === "view" ||
      meta?.origin === "routine",
  );
  const canWrite = $derived(
    !readonly &&
      !historyLoading &&
      !historyError &&
      !agentsLoading &&
      !agentsError,
  );
  const rendered = $derived(
    messages.filter(
      (m) =>
        !shown ||
        (m.id !== shown.userId &&
          m.id !== shown.assistantId &&
          m.client_message_id !== shown.key),
    ),
  );
  const title = $derived(
    meta?.title || shown?.prompt || (selected ? "Session" : "New session"),
  );
  const starters = $derived(
    activeAgent?.show_starters === false
      ? []
      : (activeAgent?.starters?.slice(0, 3) ?? []),
  );

  onMount(() => {
    const mq = matchMedia("(max-width: 720px)");
    const measure = () => {
      narrow = mq.matches;
      navOpen = !mq.matches;
    };
    measure();
    mq.addEventListener("change", measure);
    const initialTheme = document.documentElement.dataset.theme;
    if (initialTheme === "light" || initialTheme === "dark")
      theme = initialTheme;
    void loadAgents();
    return () => {
      disposed = true;
      connection?.close();
      mq.removeEventListener("change", measure);
    };
  });

  $effect(() => {
    const id = selected;
    untrack(() => {
      historyVersion++;
      historyError = "";
      loadingEarlier = false;
      hasEarlier = false;
      autoFollow = true;
      draft = "";
      submitError = "";
      messages = [];
      meta = null;
      if (id && adopted === id) {
        adopted = "";
        historyLoading = false;
        if (!busy) void loadHistory(id, true);
        return;
      }
      if (id) void loadHistory(id);
      else {
        historyLoading = false;
        setPreferred();
      }
    });
  });

  $effect(() => {
    if (narrow && navOpen && dialog && !dialog.open) dialog.showModal();
  });

  function setPreferred() {
    const mostRecent = meta?.agents?.[0]?.id;
    if (mostRecent) {
      agentId = agents.some((agent) => agent.id === mostRecent)
        ? mostRecent
        : "";
    } else {
      agentId =
        agents.find((agent) => agent.is_starter)?.id ?? agents[0]?.id ?? "";
    }
  }
  async function loadAgents() {
    agentsLoading = true;
    agentsError = "";
    try {
      const all: Agent[] = [];
      let page: PageResult<Agent>;
      do {
        page = await api<PageResult<Agent>>(
          "/agents?kind=agent&limit=100&skip=" + all.length,
        );
        all.push(...page.items);
      } while (!disposed && page.items.length && all.length < page.total);
      if (!disposed) {
        agents = all.filter((a) => a.can_run && a.status === "published");
        setPreferred();
      }
    } catch (cause) {
      if (!disposed) agentsError = errorText(cause);
    } finally {
      if (!disposed) agentsLoading = false;
    }
  }
  async function loadHistory(id: string, settling = false) {
    const version = ++historyVersion;
    if (!settling) historyLoading = true;
    historyError = "";
    try {
      const [thread, result] = await Promise.all([
        api<Conversation>(
          "/conversations/" + encodeURIComponent(id) + "/metadata",
        ),
        api<PageResult<Message>>(historyPath(id)),
      ]);
      if (disposed || version !== historyVersion || selected !== id) return;
      meta = thread;
      messages = result.items;
      hasEarlier = result.total > messages.length;
      if (!settling) setPreferred();
      if (
        settling &&
        live?.id === id &&
        !live.error &&
        !live.interaction &&
        result.items.some((m) => m.id === live?.assistantId)
      )
        live = null;
      if (autoFollow) void scrollEnd();
    } catch (cause) {
      if (!disposed && version === historyVersion)
        historyError = errorText(cause);
    } finally {
      if (version === historyVersion && !disposed) historyLoading = false;
    }
  }
  async function earlier() {
    const first = messages[0];
    if (!selected || !first || loadingEarlier) return;
    const id = selected;
    const version = historyVersion;
    const previous = scroller.scrollHeight;
    loadingEarlier = true;
    try {
      const result = await api<PageResult<Message>>(historyPath(id, first.id));
      if (disposed || version !== historyVersion) return;
      messages = [
        ...new Map(
          [...result.items, ...messages].map((m) => [m.id, m]),
        ).values(),
      ];
      hasEarlier = result.items.length > 0 && messages.length < result.total;
      await tick();
      if (version === historyVersion && scroller)
        scroller.scrollTop += scroller.scrollHeight - previous;
    } catch (cause) {
      if (!disposed && version === historyVersion)
        historyError = errorText(cause);
    } finally {
      if (!disposed && version === historyVersion) loadingEarlier = false;
    }
  }
  async function navigate(id: string | null) {
    if (narrow) hideNav();
    if (selected === id) {
      if (!id && !busy) {
        live = null;
        draft = "";
        submitError = "";
        setPreferred();
      }
      return;
    }
    await goto(consoleHref("chat", id), { shallow: true });
  }
  function hideNav() {
    if (dialog?.open) dialog.close();
    navOpen = false;
    if (narrow) void tick().then(() => menuButton?.focus());
  }
  async function scrollEnd() {
    await tick();
    if (scroller && autoFollow) scroller.scrollTop = scroller.scrollHeight;
  }
  function changeTheme() {
    theme = theme === "system" ? "dark" : theme === "dark" ? "light" : "system";
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("agenticos.svelte.theme", theme);
    } catch {
      /* Theme still applies to this page. */
    }
  }
  async function send() {
    const prompt = draft.trim();
    const org = session.activeOrg?.id;
    const agent = activeAgent;
    if (!prompt || !org || !agent || busy || !canWrite) return;
    const key = correlationId();
    const id = selected;
    submitError = "";
    live = {
      key,
      id,
      prompt,
      response: "",
      agent: agent.name,
      userId: "",
      assistantId: "",
      activity: "Connecting…",
      sent: false,
      stopped: false,
      interaction: false,
      error: "",
    };
    busy = true;
    stopping = false;
    draft = "";
    autoFollow = true;
    void scrollEnd();
    try {
      const [config, token] = await Promise.all([
        api<{ ws_url: string }>("/public/endpoints"),
        session.accessToken(),
      ]);
      if (disposed || live?.key !== key || session.activeOrg?.id !== org)
        return;
      connection = openTurn(
        config.ws_url,
        token,
        {
          organizationId: org,
          agentId: agent.id,
          conversationId: id,
          prompt,
          clientId: key,
        },
        (event) => consume(key, event),
      );
    } catch (cause) {
      consume(key, { type: "error", text: errorText(cause) });
    }
  }
  function consume(key: string, event: TurnEvent) {
    if (disposed || !live || live.key !== key) return;
    switch (event.type) {
      case "open":
        live.sent = true;
        live.activity = "Working…";
        break;
      case "created": {
        const inDraft = selected === null;
        live.id = event.id;
        revision++;
        if (inDraft) {
          adopted = event.id;
          void goto(consoleHref("chat", event.id), {
            shallow: true,
            replace: true,
          });
        }
        break;
      }
      case "accepted":
        live.userId = event.id;
        break;
      case "saved":
        live.assistantId = event.id;
        break;
      case "delta":
        live.response += event.text;
        live.activity = "";
        break;
      case "output":
        if (!live.response) live.response = event.text;
        break;
      case "activity":
        live.activity = event.text;
        break;
      case "interaction":
        live.interaction = true;
        break;
      case "complete":
        live.stopped = event.stopped;
        live.activity = "Finishing…";
        break;
      case "error":
        if (live.sent) {
          live.error = event.text;
        } else {
          if (live.id === selected) {
            draft = live.prompt;
            submitError = event.text;
          }
          live = null;
        }
        finish();
        break;
      case "ready":
        finish();
        break;
    }
    if (autoFollow) void scrollEnd();
  }
  function finish() {
    connection?.close();
    connection = undefined;
    stopping = false;
    busy = false;
    revision++;
    if (live?.id && selected === live.id) void loadHistory(live.id, true);
  }
  function stop() {
    if (busy && connection?.stop() && live) {
      stopping = true;
      live.activity = "Stopping…";
    }
  }
</script>

<svelte:head><title>{title} · AgenticOS</title></svelte:head>

<div class="shell" class:with-nav={!narrow && navOpen}>
  {#snippet sidebar()}<SessionList
      {selected}
      refresh={revision}
      onselect={navigate}
      onclose={hideNav}
    />{/snippet}
  {#if narrow && navOpen}
    <dialog
      bind:this={dialog}
      onclose={() => (navOpen = false)}
      aria-label="Workspace sessions"
    >
      {@render sidebar()}
    </dialog>
  {:else if !narrow && navOpen}
    <div class="sidebar">{@render sidebar()}</div>
  {/if}
  <main>
    <header class="topbar">
      {#if !navOpen || narrow}<button
          class="icon"
          bind:this={menuButton}
          aria-label="Open sessions"
          title="Open sessions"
          onclick={() => (navOpen = true)}
        >
          {#if narrow}<Menu size={18} />{:else}<PanelLeftOpen size={17} />{/if}
        </button>{/if}
      <div class="crumb">
        <FolderClosed size={15} /><span>
          {session.activeOrg?.name}
        </span><ChevronRight size={12} /><strong>{title}</strong>
      </div>
      <button
        class="icon"
        title={"Theme: " + theme}
        aria-label={"Change theme (currently " + theme + ")"}
        onclick={changeTheme}
      >
        {#if theme === "system"}<Monitor
            size={16}
          />{:else if theme === "dark"}<Moon size={16} />{:else}<Sun
            size={16}
          />{/if}
      </button>
      <a class="classic" href={classic} data-sveltekit-reload>
        <ArrowLeftRight size={14} /> Return to Classic
      </a>
    </header>
    <div
      class="content"
      class:empty
      bind:this={scroller}
      onscroll={() =>
        (autoFollow =
          scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <
          100)}
    >
      {#if empty}
        <div class="start">
          <div class="tile"><Terminal size={27} strokeWidth={1.8} /></div>
          <h1>What are we working on?</h1>
          {@render form()}
          {#if starters.length}
            <div class="starters">
              {#each starters as prompt}<button
                  onclick={() => (draft = prompt)}
                >
                  {activeAgent?.starter_titles?.[prompt] || prompt}<ArrowUpRight
                    size={13}
                  />
                </button>{/each}
            </div>
          {/if}
        </div>
      {:else if historyLoading}
        <p class="state" role="status">Loading conversation…</p>
      {:else}
        {#if historyError}<p class="state error" role="alert">
            {historyError}
            {#if selected}<button
                onclick={() => selected && loadHistory(selected)}
              >
                Retry
              </button>{/if}
          </p>{/if}
        <Transcript
          messages={rendered}
          {agents}
          agentName={meta?.agents?.[0]?.name || "Agent"}
          liveText={shown?.response ?? ""}
          livePrompt={shown?.prompt ?? ""}
          liveAuthor={shown?.agent ?? "Agent"}
          activity={shown?.activity ?? ""}
          pending={!!shown && busy}
          stopped={!!shown?.stopped}
          interaction={!!shown?.interaction}
          {classic}
          {hasEarlier}
          {loadingEarlier}
          {earlier}
        />
        {#if !messages.length && !shown && !historyError}<p class="state">
            No messages in this session yet.
          </p>{/if}
      {/if}
    </div>
    {#if !empty}<div class="dock">{@render form()}</div>{/if}
    <footer class="statusbar">
      <span>
        <span class="status-dot"></span>{busy
          ? "Turn in progress"
          : session.user?.full_name || "Signed in"}
      </span><span class="key-hint">
        Enter to send <i></i> Shift + Enter for a new line
      </span>
    </footer>
  </main>
</div>

{#snippet form()}
  {#if agentsError}<p class="notice error" role="alert">
      {agentsError} <button onclick={loadAgents}>Retry</button>
    </p>
  {:else if !agentsLoading && !agents.length}<p class="notice">
      No published agents are available to run in this workspace.
    </p>{/if}
  {#if readonly}<p class="notice">This conversation is read-only.</p>{/if}
  {#if submitError || shown?.error}<p class="notice error" role="alert">
      {submitError || shown?.error}
    </p>{/if}
  {#if busy && !shown}<p class="notice">
      Another conversation is receiving a response.
    </p>{/if}
  <Composer
    {agents}
    bind:agentId
    bind:draft
    busy={busy && !!shown}
    stoppable={!!shown?.sent && !stopping}
    disabled={!canWrite || (busy && !shown)}
    onsubmit={send}
    onstop={stop}
  />
{/snippet}

<style>
  .shell {
    display: grid;
    height: 100dvh;
    grid-template-columns: minmax(0, 1fr);
    overflow: hidden;
  }
  .shell.with-nav {
    grid-template-columns: clamp(228px, 19vw, 286px) minmax(0, 1fr);
  }
  .sidebar,
  main {
    min-width: 0;
    min-height: 0;
  }
  main {
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  .topbar {
    min-height: 48px;
    flex: none;
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 17px;
  }
  .crumb {
    display: flex;
    gap: 9px;
    align-items: center;
    min-width: 0;
    flex: 1;
    color: var(--muted);
    font: 11px/1.4 var(--mono);
  }
  .crumb span,
  .crumb strong {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .crumb span {
    max-width: 38%;
  }
  .crumb strong {
    font-weight: 500;
    color: var(--ink);
  }
  .crumb :global(svg) {
    flex: none;
  }
  .icon,
  .classic {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border-radius: 5px;
    font-size: 12px;
    white-space: nowrap;
  }
  .icon {
    width: 30px;
    height: 30px;
    color: var(--muted);
  }
  .classic {
    border: 1px solid var(--border);
    padding: 5px 9px;
    text-decoration: none;
    font-weight: 550;
  }
  .icon:hover,
  .classic:hover {
    background: var(--panel);
  }
  .content {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
  }
  .content.empty {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: safe center;
  }
  .start,
  .dock {
    width: 100%;
    max-width: 52rem;
    margin-inline: auto;
    padding-inline: clamp(18px, 4vw, 50px);
  }
  .start {
    padding-block: 42px 9vh;
  }
  .tile {
    display: grid;
    width: 46px;
    height: 46px;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--tint);
    color: var(--accent);
    margin-bottom: 21px;
  }
  h1 {
    font-size: clamp(27px, 3.2vw, 43px);
    letter-spacing: -0.048em;
    line-height: 1.12;
    font-weight: 565;
    margin: 0 0 23px;
  }
  .dock {
    flex: none;
    padding-block: 8px 16px;
  }
  .starters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
  }
  .starters button {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 6px 9px;
    font-size: 12px;
    text-align: start;
  }
  .starters button:hover {
    background: var(--panel);
  }
  .state,
  .notice {
    color: var(--muted);
    font-size: 13px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .state {
    text-align: center;
    padding: 24px;
  }
  .notice {
    margin: 0 0 8px;
  }
  .state button,
  .notice button {
    text-decoration: underline;
  }
  .error {
    color: var(--danger);
  }
  .statusbar {
    flex: none;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    border-top: 1px solid var(--border);
    height: 29px;
    padding: 0 16px;
    font: 10px/1.5 var(--mono);
    color: var(--muted);
  }
  .statusbar span {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .status-dot {
    height: 6px;
    width: 6px;
    background: var(--accent);
    border-radius: 50%;
  }
  i {
    width: 2px;
    height: 2px;
    border-radius: 50%;
    background: var(--muted);
  }
  dialog {
    position: fixed;
    inset: 0 auto 0 0;
    padding: 0;
    margin: 0;
    border: 0;
    width: min(310px, 88vw);
    height: 100%;
    max-height: 100%;
    color: var(--ink);
    background: var(--panel);
  }
  dialog::backdrop {
    background: #13160f65;
  }
  @media (max-width: 720px) {
    .shell,
    .shell.with-nav {
      grid-template-columns: minmax(0, 1fr);
    }
    .topbar {
      height: 52px;
      gap: 5px;
      padding: 4px 8px;
    }
    .icon,
    .classic {
      min-height: 42px;
      min-width: 40px;
    }
    .classic {
      padding: 4px 8px;
      border: 0;
    }
    .crumb {
      gap: 5px;
    }
    .crumb > :global(svg:first-child),
    .crumb span,
    .crumb > :global(svg:nth-child(3)) {
      display: none;
    }
    .start {
      padding-block: 34px;
    }
    .statusbar {
      display: none;
    }
    .dock {
      padding: 8px 10px max(10px, env(safe-area-inset-bottom));
    }
  }
</style>
