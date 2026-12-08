<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { LogOut } from "@lucide/svelte";
  import { session } from "./session.svelte.ts";
  import { consoleHref } from "./workspaces.ts";

  let error = $state(""),
    busy = $state(false);
  async function changeWorkspace(event: Event) {
    const id = (event.currentTarget as HTMLSelectElement).value;
    if (page.url.searchParams.has("id")) {
      await goto(consoleHref("chat", null), { replace: true, shallow: true });
    }
    session.selectOrg(id);
  }
  async function signOut() {
    busy = true;
    error = "";
    try {
      await session.logout();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Could not sign out.";
    } finally {
      busy = false;
    }
  }
</script>

<div class="workspace-controls">
  <label>
    <span>Workspace</span>
    <select value={session.activeOrg?.id} onchange={changeWorkspace}>
      {#each session.organizations as org (org.id)}<option value={org.id}>
          {org.name}
        </option>{/each}
    </select>
  </label>
  <button
    type="button"
    class="signout"
    aria-label="Sign out"
    title="Sign out"
    disabled={busy}
    onclick={signOut}
  >
    <LogOut size={16} aria-hidden="true" />
  </button>
  {#if error}<p role="alert">{error}</p>{/if}
</div>

<style>
  .workspace-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.4rem;
    color: var(--ink);
  }
  label {
    flex: 1 1 5rem;
    min-width: 0;
    display: grid;
    gap: 0.3rem;
  }
  label span {
    font:
      500 0.72rem/1.2 ui-monospace,
      monospace;
    color: var(--muted);
  }
  select,
  .signout {
    min-height: 2.25rem;
    border: 1px solid var(--border);
    border-radius: 0.35rem;
    color: var(--ink);
    background: var(--panel);
  }
  select {
    width: 100%;
    padding: 0.3rem 0.4rem;
    font: inherit;
    font-size: 0.875rem;
    text-overflow: ellipsis;
  }
  .signout {
    display: grid;
    place-items: center;
    width: 2.25rem;
    cursor: pointer;
  }
  p {
    flex-basis: 100%;
    margin: 0;
    font-size: 0.8rem;
  }
</style>
