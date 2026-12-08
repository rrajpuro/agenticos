<script lang="ts">
  import { onMount } from "svelte";
  import { classicHref } from "#lib/workspaces.ts";
  import { ApiError, readJson } from "#lib/http.ts";
  import { session } from "#lib/session.svelte.ts";

  let branding = $state<{
    app_name?: string | null;
    password_sign_in_enabled?: boolean;
  } | null>(null);
  let email = $state(""),
    password = $state(""),
    challenge = $state<string | null>(null),
    code = $state("");
  let error = $state(""),
    working = $state(false);
  onMount(() => {
    readJson<NonNullable<typeof branding>>("/branding")
      .then((value) => {
        branding = value;
      })
      .catch(() => {
        error =
          "Sign-in options could not be loaded. Open Classic or reload to try again.";
      });
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (working) return;
    working = true;
    error = "";
    try {
      if (challenge) await session.verify(challenge, code.trim());
      else {
        challenge = await session.login(email.trim(), password);
        password = "";
      }
    } catch (cause) {
      error =
        cause instanceof ApiError &&
        (cause.status === 401 || cause.status === 400)
          ? challenge
            ? "The verification code was not accepted."
            : "The email or password was not accepted."
          : cause instanceof Error
            ? cause.message
            : "Sign-in failed. Please try again.";
    } finally {
      working = false;
    }
  }
</script>

<svelte:head>
  <title>Sign in · {branding?.app_name || "AgenticOS"}</title>
</svelte:head>
<main class="sign-in">
  <div class="signin-panel">
    <div class="identity">
      <img src="/icon" width="26" height="26" alt="" />{branding?.app_name ||
        "AgenticOS"}
    </div>
    <h1>{challenge ? "Two-step verification" : "Sign in"}</h1>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if branding && branding.password_sign_in_enabled !== false}
      <form onsubmit={submit}>
        {#if challenge}
          <label>
            Authenticator or recovery code<input
              bind:value={code}
              autocomplete="one-time-code"
              required
            />
          </label>
        {:else}
          <label>
            Email<input
              type="email"
              name="email"
              autocomplete="username"
              bind:value={email}
              required
            />
          </label>
          <label>
            Password<input
              type="password"
              name="password"
              autocomplete="current-password"
              bind:value={password}
              required
            />
          </label>
        {/if}
        <button class="primary" type="submit" disabled={working}>
          {working ? "Signing in…" : challenge ? "Verify" : "Sign in"}
        </button>
        {#if challenge}<button
            class="text-button"
            type="button"
            onclick={() => {
              challenge = null;
              code = "";
              error = "";
            }}
          >
            Back to sign in
          </button>{/if}
      </form>
    {:else if branding}
      <p>Use your organization’s sign-in provider in Classic.</p>
    {:else if !error}
      <p role="status">Loading sign-in options…</p>
    {/if}
    <a class="classic" href={classicHref(null, true)} data-sveltekit-reload>
      Return to Classic
    </a>
    {#if branding?.password_sign_in_enabled !== false && !challenge}
      <p class="hint">
        SSO, password recovery and account registration are available in
        Classic.
      </p>
    {/if}
  </div>
</main>

<style>
  .sign-in {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 1.5rem;
    background: var(--bg);
    color: var(--ink);
  }
  .signin-panel {
    width: min(100%, 25rem);
    padding: clamp(1.5rem, 5vw, 2.5rem);
    border: 1px solid var(--border);
    border-radius: 0.8rem;
    background: var(--panel);
  }
  .identity {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    font:
      600 0.9rem/1.2 ui-monospace,
      monospace;
  }
  h1 {
    font-size: 1.75rem;
    margin: 2rem 0 1.5rem;
  }
  form,
  label {
    display: grid;
    gap: 0.5rem;
  }
  form {
    gap: 1.1rem;
  }
  label {
    font-size: 0.85rem;
    font-weight: 550;
  }
  input,
  .primary {
    min-height: 2.7rem;
    border: 1px solid var(--border);
    border-radius: 0.375rem;
    padding: 0.6rem 0.75rem;
    font: inherit;
  }
  input {
    background: var(--bg);
    color: var(--ink);
  }
  .primary {
    margin-top: 0.3rem;
    background: var(--ink);
    color: var(--bg);
    cursor: pointer;
  }
  .text-button {
    background: transparent;
    color: var(--muted);
    border: 0;
    cursor: pointer;
  }
  .classic {
    display: inline-block;
    margin-top: 1.5rem;
    font-size: 0.85rem;
    color: var(--ink);
    text-decoration: underline;
  }
  .hint {
    color: var(--muted);
    font-size: 0.8rem;
    line-height: 1.5;
  }
  .error {
    color: var(--ink);
    border-inline-start: 2px solid var(--accent);
    padding-inline-start: 0.7rem;
  }
</style>
