<script lang="ts">
  import { page } from "$app/state";
  import { session } from "./session.svelte.ts";
  import { classicHref } from "./workspaces.ts";
  let selected = $state("");
  function open(event: SubmitEvent) {
    event.preventDefault();
    session.selectOrg(selected);
  }
</script>

<svelte:head><title>Choose a workspace · AgenticOS</title></svelte:head>
<main class="picker">
  <form onsubmit={open}>
    <img src="/icon" width="32" height="32" alt="" />
    <h1>Choose a workspace</h1>
    <p>Signed in as {session.user?.email}</p>
    <label>
      Workspace
      <select required bind:value={selected}>
        <option value="" disabled>Select a workspace</option>
        {#each session.organizations as org (org.id)}<option value={org.id}>
            {org.name}
          </option>{/each}
      </select>
    </label>
    <button disabled={!selected} type="submit">Open chat</button>
    <a
      href={classicHref(page.url.searchParams.get("id"))}
      data-sveltekit-reload
    >
      Return to Classic
    </a>
  </form>
</main>

<style>
  .picker {
    display: grid;
    place-items: center;
    min-height: 100dvh;
    padding: 1.5rem;
    color: var(--ink);
    background: var(--bg);
  }
  form {
    width: min(100%, 26rem);
    border: 1px solid var(--border);
    border-radius: 0.8rem;
    padding: 2rem;
    background: var(--panel);
  }
  h1 {
    margin: 1.2rem 0 0.35rem;
    font-size: 1.65rem;
  }
  p {
    color: var(--muted);
    overflow-wrap: anywhere;
    margin: 0 0 1.7rem;
  }
  label {
    display: grid;
    gap: 0.4rem;
    font-size: 0.85rem;
  }
  select,
  button {
    width: 100%;
    border: 1px solid var(--border);
    border-radius: 0.35rem;
    min-height: 2.75rem;
    padding: 0.5rem;
    font: inherit;
  }
  select {
    background: var(--bg);
    color: var(--ink);
  }
  button {
    cursor: pointer;
    margin: 1rem 0;
    color: var(--bg);
    background: var(--ink);
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  a {
    color: var(--ink);
    font-size: 0.85rem;
    text-decoration: underline;
  }
</style>
