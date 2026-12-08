<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { session } from "#lib/session.svelte.ts";
  import WorkspacePicker from "#lib/WorkspacePicker.svelte";
  import { classicHref, consoleHref } from "#lib/workspaces.ts";
  import "../app.css";

  let { children }: { children: Snippet } = $props();
  let login = $derived(page.route.id === "/login");
  let id = $derived(page.url.searchParams.get("id"));

  onMount(() => {
    document.cookie =
      "agenticos-frontend=svelte; Path=/; SameSite=Lax; Max-Age=31536000" +
      (location.protocol === "https:" ? "; Secure" : "");
    try {
      const theme = JSON.parse(localStorage.getItem("theme-storage") || "{}")
        ?.state?.theme;
      if (theme === "dark" || theme === "light")
        document.documentElement.dataset.theme = theme;
    } catch {
      /* The system theme applies without a browser preference. */
    }
    const stop = session.watch();
    void session.load();
    return stop;
  });

  $effect(() => {
    if (session.status === "anonymous" && !login)
      void goto(consoleHref("login", id), { replace: true });
    if (session.status === "ready" && login)
      void goto(consoleHref("chat", id), { replace: true });
  });
</script>

{#if session.status === "error"}
  <main class="session-state">
    <h1>Workspace unavailable</h1>
    <p role="alert">{session.error}</p>
    <button onclick={() => session.load(true)}>Try again</button>
    <a href={classicHref(id, login)} data-sveltekit-reload>Return to Classic</a>
  </main>
{:else if session.status === "anonymous" && login}
  {@render children()}
{:else if session.status === "ready" && !login && !session.user?.mfa_verified && (session.user?.mfa_required || session.activeOrg?.require_mfa)}
  <main class="session-state">
    <h1>Two-step verification required</h1>
    <p>Complete verification in Classic to use this workspace.</p>
    <a href={classicHref(id)} data-sveltekit-reload>Continue in Classic</a>
  </main>
{:else if session.status === "ready" && !login && !session.activeOrg && session.organizations.length}
  <WorkspacePicker />
{:else if session.status === "ready" && !login && !session.activeOrg}
  <main class="session-state">
    <h1>No workspace available</h1>
    <p>Open Classic to create or join a workspace.</p>
    <a href={classicHref(null)} data-sveltekit-reload>Open Classic</a>
    <button onclick={() => session.load(true)}>Check again</button>
  </main>
{:else if session.status === "ready" && !login}
  {#key session.revision}{@render children()}{/key}
{:else}
  <main class="session-state"><p role="status">Opening workspace…</p></main>
{/if}

<style>
  .session-state {
    max-width: 32rem;
    padding: 2rem;
    margin: 16vh auto 0;
  }
  .session-state button,
  .session-state a {
    margin-right: 1rem;
  }
</style>
