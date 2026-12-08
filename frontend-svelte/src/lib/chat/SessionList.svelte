<script lang="ts">
  import { untrack } from "svelte";
  import {
    Search,
    SquarePen,
    MessagesSquare,
    PanelLeftClose,
    RotateCcw,
    X,
  } from "@lucide/svelte";
  import WorkspaceControls from "#lib/WorkspaceControls.svelte";
  import { api } from "#lib/api.ts";
  import { errorText } from "#lib/http.ts";
  import {
    chatListPath,
    sessionDay,
    type Conversation,
    type PageResult,
  } from "./model.ts";

  let {
    selected,
    refresh,
    onselect,
    onclose,
  }: {
    selected: string | null;
    refresh: number;
    onselect: (id: string | null) => void;
    onclose: () => void;
  } = $props();
  let query = $state("");
  let rows = $state<Conversation[]>([]);
  let total = $state(0);
  let loading = $state(true);
  let error = $state("");
  let request = 0;
  let fetched = $state(0);
  let previousQuery = "";
  let retry = $state(0);
  const now = new Date();
  const buckets = $derived(
    ["Today", "Yesterday", "Earlier"].map((label) => ({
      label,
      rows: rows.filter((row) => sessionDay(row, now) === label),
    })),
  );
  async function fetchList(
    value: string,
    append: boolean,
    version: number,
    signal?: AbortSignal,
  ) {
    loading = true;
    error = "";
    try {
      const page = await api<PageResult<Conversation>>(
        chatListPath(value, append ? fetched : 0),
        { signal },
      );
      if (version !== request) return;
      rows = append
        ? [
            ...new Map(
              [...rows, ...page.items].map((row) => [row.id, row]),
            ).values(),
          ]
        : page.items;
      total = page.total;
      fetched = append ? fetched + page.items.length : page.items.length;
      if (!page.items.length) total = fetched;
    } catch (cause) {
      if (version === request && !signal?.aborted) error = errorText(cause);
    } finally {
      if (version === request) loading = false;
    }
  }
  $effect(() => {
    const value = query;
    refresh;
    retry;
    const version = ++request;
    if (value !== previousQuery) {
      previousQuery = value;
      rows = [];
      total = 0;
      loading = true;
      error = "";
    }
    const abort = new AbortController();
    const timer = window.setTimeout(
      () => untrack(() => void fetchList(value, false, version, abort.signal)),
      value ? 180 : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  });
</script>

<aside class="sessions" aria-label="Session navigation">
  <div class="brand">
    <img src="/icon" alt="" width="28" height="28" />
    <span>AgenticOS</span>
    <button class="close icon" aria-label="Close sessions" onclick={onclose}>
      <PanelLeftClose size={17} />
    </button>
  </div>
  <div class="list-tools">
    <button class="new-session" onclick={() => onselect(null)}>
      <SquarePen size={16} strokeWidth={1.8} /> New session
    </button>
    <div class="search">
      <Search size={15} aria-hidden="true" />
      <input
        aria-label="Search sessions"
        placeholder="Search sessions"
        bind:value={query}
      />
      {#if query}<button aria-label="Clear search" onclick={() => (query = "")}>
          <X size={13} />
        </button>{/if}
    </div>
  </div>
  <nav class="session-rows" aria-label="Conversations" aria-busy={loading}>
    {#if error}
      <div class="list-message" role="alert">
        {error}
        <button onclick={() => retry++}><RotateCcw size={13} /> Retry</button>
      </div>
    {:else if loading && !rows.length}
      <p class="list-message" role="status">Loading sessions…</p>
    {:else if !rows.length}
      <p class="list-message">
        {query ? "No matching sessions." : "No sessions yet."}
      </p>
    {/if}
    {#each buckets as bucket (bucket.label)}
      {#if bucket.rows.length}
        <h2>{bucket.label}</h2>
        {#each bucket.rows as row (row.id)}
          <button
            class="session-row"
            aria-current={selected === row.id ? "page" : undefined}
            title={row.title || "Untitled session"}
            onclick={() => onselect(row.id)}
          >
            <MessagesSquare size={15} aria-hidden="true" strokeWidth={1.6} />
            <span>{row.title || "Untitled session"}</span>
          </button>
        {/each}
      {/if}
    {/each}
    {#if rows.length && fetched < total}
      <button
        class="more"
        disabled={loading}
        onclick={() => fetchList(query, true, ++request)}
      >
        Load more sessions
      </button>
    {/if}
  </nav>
  <footer><WorkspaceControls /></footer>
</aside>

<style>
  .sessions {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border-inline-end: 1px solid var(--border);
  }
  .brand {
    padding: 0 19px;
    display: flex;
    gap: 10px;
    align-items: center;
    height: 64px;
    flex: none;
  }
  .brand img {
    border-radius: 6px;
  }
  .brand span {
    font-size: 19px;
    font-weight: 730;
    letter-spacing: -1.1px;
  }
  .icon {
    display: grid;
    place-items: center;
    color: var(--muted);
    width: 34px;
    height: 34px;
    border-radius: 5px;
  }
  .icon:hover {
    color: var(--ink);
    background: var(--border);
  }
  .close {
    margin-inline-start: auto;
  }
  .list-tools {
    display: grid;
    gap: 11px;
    margin: 10px 14px 17px;
  }
  .new-session {
    display: flex;
    gap: 9px;
    align-items: center;
    padding: 0 14px;
    height: 38px;
    border-radius: 7px;
    background: var(--ink);
    color: var(--bg);
    font-size: 13px;
    font-weight: 600;
  }
  .new-session:hover {
    opacity: 0.85;
  }
  .search {
    display: flex;
    gap: 8px;
    padding: 0 9px;
    align-items: center;
    border: 1px solid var(--border);
    height: 33px;
    border-radius: 6px;
    color: var(--muted);
  }
  .search:focus-within {
    outline: 2px solid var(--accent);
  }
  .search input {
    min-width: 0;
    flex: 1;
    background: none;
    border: 0;
    font-size: 12px;
    outline: none;
  }
  .search button {
    display: grid;
    place-items: center;
  }
  .session-rows {
    overflow: auto;
    flex: 1;
    padding: 0 10px 18px;
    min-height: 0;
  }
  h2 {
    color: var(--muted);
    font: 500 10px/1.4 var(--mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 0 10px;
    margin: 19px 0 7px;
  }
  h2:first-child {
    margin-top: 5px;
  }
  .session-row {
    display: flex;
    gap: 9px;
    width: 100%;
    min-height: 34px;
    align-items: center;
    padding: 7px 10px;
    text-align: start;
    border-radius: 5px;
    font-size: 12.5px;
  }
  .session-row :global(svg) {
    flex: none;
    color: var(--muted);
  }
  .session-row span {
    display: block;
    text-overflow: ellipsis;
    overflow: hidden;
    white-space: nowrap;
  }
  .session-row:hover {
    background: var(--border);
  }
  .session-row[aria-current] {
    color: var(--accent);
    background: var(--tint);
    font-weight: 620;
  }
  .session-row[aria-current] :global(svg) {
    color: var(--accent);
  }
  .list-message,
  .more {
    font-size: 12px;
    line-height: 1.5;
    color: var(--muted);
    padding: 8px 10px;
    overflow-wrap: anywhere;
  }
  .list-message button {
    display: flex;
    align-items: center;
    gap: 4px;
    text-decoration: underline;
  }
  footer {
    border-top: 1px solid var(--border);
    padding: 12px 14px;
  }
  @media (hover: none) {
    .session-row,
    .new-session,
    .search,
    .icon {
      min-height: 44px;
    }
  }
</style>
