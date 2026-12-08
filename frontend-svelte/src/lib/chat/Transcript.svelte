<script lang="ts">
  import { Cpu, Paperclip, Terminal, UserRound } from "@lucide/svelte";
  import type { Agent, Message } from "./model.ts";

  let {
    messages,
    agents,
    agentName,
    liveText,
    livePrompt,
    liveAuthor,
    activity,
    pending,
    stopped,
    interaction,
    classic,
    hasEarlier,
    loadingEarlier,
    earlier,
  }: {
    messages: Message[];
    agents: Agent[];
    agentName: string;
    liveText: string;
    livePrompt: string;
    liveAuthor: string;
    activity: string;
    pending: boolean;
    stopped: boolean;
    interaction: boolean;
    classic: string;
    hasEarlier: boolean;
    loadingEarlier: boolean;
    earlier: () => void;
  } = $props();
  const clock = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
</script>

{#snippet text(content: string)}
  {#each content.split(/^`{3}[^\n]*\n?/m) as part, index}
    {#if index % 2}<pre><code>{part.trimEnd()}</code
        ></pre>{:else if part.trim()}<p>{part.trim()}</p>{/if}
  {/each}
{/snippet}

<div class="transcript">
  {#if hasEarlier}<button
      class="earlier"
      onclick={earlier}
      disabled={loadingEarlier}
    >
      {loadingEarlier ? "Loading…" : "Load earlier messages"}
    </button>{/if}
  {#each messages as m (m.id)}
    <article class:user={m.role === "user"}>
      <header>
        <span class="face">
          {#if m.role === "user"}<UserRound size={13} />{:else}<Cpu
              size={13}
            />{/if}
        </span>
        <strong>
          {m.role === "user"
            ? m.sender?.name || "You"
            : m.role === "system"
              ? "System"
              : (agents.find((a) => a.id === m.agent_id)?.name ?? agentName)}
        </strong>
        <time datetime={m.created_at}>
          {clock.format(new Date(m.created_at))}
        </time>
      </header>
      <div class="body">
        {#each m.tool_calls ?? [] as tool (tool.id)}
          <details>
            <summary>
              <Terminal size={14} />
              {tool.tool_name} <small>{tool.status}</small>
            </summary><a href={classic} data-sveltekit-reload>
              View tool details in Classic
            </a>
          </details>
        {/each}
        {@render text(m.content)}
        {#each m.files ?? [] as file (file.id)}<div class="file">
            <Paperclip size={13} />
            {file.filename}
          </div>{/each}
        {#if m.run_error}<p class="error">
            {m.run_error}
          </p>{:else if m.run_status === "cancelled"}<small>Stopped</small>{/if}
      </div>
    </article>
  {/each}
  {#if livePrompt}
    <article class="user">
      <header>
        <span class="face"><UserRound size={13} /></span><strong>You</strong>
      </header>
      <div class="body">{@render text(livePrompt)}</div>
    </article>
  {/if}
  {#if liveText || pending || stopped || interaction}
    <article>
      <header>
        <span class="face"><Cpu size={13} /></span><strong>{liveAuthor}</strong>
      </header>
      <div class="body">
        {@render text(liveText)}
        {#if interaction}<p>
            <a href={classic} data-sveltekit-reload>
              Continue this interaction in Classic →
            </a>
          </p>
        {:else if stopped}<small>Stopped</small>
        {:else if pending}<small role="status">
            {activity || "Working…"}
          </small>{/if}
      </div>
    </article>
  {/if}
</div>

<style>
  .transcript {
    max-width: 52rem;
    width: 100%;
    margin: auto;
    padding: 28px clamp(18px, 4vw, 50px) 12px;
  }
  article {
    padding: 19px 0;
    min-width: 0;
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
  }
  header strong {
    font-weight: 625;
  }
  .face {
    width: 22px;
    height: 22px;
    display: grid;
    place-items: center;
    color: var(--accent);
    background: var(--tint);
    border-radius: 5px;
    flex: none;
  }
  .user .face {
    background: var(--panel);
    color: var(--muted);
  }
  time,
  small {
    color: var(--muted);
    font: 10.5px/1.5 var(--mono);
  }
  .body {
    margin-inline-start: 30px;
    font-size: 14.5px;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }
  .body p {
    white-space: pre-wrap;
    margin: 8px 0 2px;
  }
  .user .body {
    margin-top: 8px;
    padding: 4px 14px 9px;
    border-inline-start: 2px solid var(--border);
    background: var(--panel);
    border-radius: 0 5px 5px 0;
  }
  .body pre {
    background: var(--panel);
    padding: 12px 15px;
    overflow: auto;
    border: 1px solid var(--border);
    border-radius: 6px;
    font: 12.5px/1.6 var(--mono);
  }
  .file,
  summary {
    display: flex;
    align-items: center;
    gap: 6px;
    font: 12px/1.6 var(--mono);
    color: var(--muted);
  }
  details {
    border-block-end: 1px solid var(--border);
    padding: 6px 0;
  }
  .earlier {
    display: block;
    margin: 0 auto;
    padding: 6px 12px;
    color: var(--muted);
    font-size: 12px;
    text-decoration: underline;
  }
  .error {
    color: var(--danger);
  }
  @media (max-width: 650px) {
    .body {
      margin-inline-start: 0;
    }
    article {
      padding: 13px 0;
    }
  }
</style>
