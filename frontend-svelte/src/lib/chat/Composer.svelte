<script lang="ts">
  import { ArrowUp, ChevronDown, Cpu, Square } from "@lucide/svelte";
  import type { Agent } from "./model.ts";

  let {
    agents,
    agentId = $bindable(),
    draft = $bindable(),
    busy,
    stoppable,
    disabled,
    onsubmit,
    onstop,
  }: {
    agents: Agent[];
    agentId: string;
    draft: string;
    busy: boolean;
    stoppable: boolean;
    disabled: boolean;
    onsubmit: () => void;
    onstop: () => void;
  } = $props();

  const agent = $derived(agents.find((a) => a.id === agentId));
  function keydown(e: KeyboardEvent) {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229)
      return;
    e.preventDefault();
    if (draft.trim() && !disabled && !busy && agent) onsubmit();
  }
</script>

<form
  class="composer"
  onsubmit={(e) => {
    e.preventDefault();
    onsubmit();
  }}
>
  <textarea
    rows="2"
    bind:value={draft}
    aria-label="Message"
    placeholder={agent ? "Message " + agent.name + "…" : "Write a message…"}
    onkeydown={keydown}
    {disabled}></textarea>
  <div class="bar">
    <label class="picker" title="Choose an agent">
      <span class="agent-dot" aria-hidden="true"><Cpu size={15} /></span>
      <span>{agent?.name ?? "Choose an agent"}</span><ChevronDown
        size={13}
        aria-hidden="true"
      />
      <select
        aria-label="Agent"
        bind:value={agentId}
        disabled={busy || disabled || !agents.length}
      >
        <option value="" disabled>Choose an agent</option>
        {#each agents as option (option.id)}<option value={option.id}>
            {option.name}
          </option>{/each}
      </select>
    </label>
    {#if busy}
      <button
        class="send"
        type="button"
        disabled={!stoppable}
        onclick={onstop}
        title="Stop response"
        aria-label="Stop response"
      >
        <Square size={13} fill="currentColor" />
      </button>
    {:else}
      <button
        class="send"
        type="submit"
        disabled={disabled || !draft.trim() || !agent}
        title="Send message"
        aria-label="Send message"
      >
        <ArrowUp size={18} />
      </button>
    {/if}
  </div>
</form>

<style>
  .composer {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 13px;
    padding: 13px 13px 11px;
    box-shadow:
      0 4px 14px #10120b08,
      0 1px 2px #10120b09;
  }
  .composer:focus-within {
    border-color: color-mix(in srgb, var(--accent) 55%, var(--border));
  }
  textarea {
    width: 100%;
    min-height: 54px;
    max-height: 175px;
    field-sizing: content;
    display: block;
    padding: 2px 4px;
    resize: none;
    outline: 0;
    background: none;
    border: 0;
    font-size: 15px;
    line-height: 1.5;
  }
  textarea:focus-visible {
    outline: none;
  }
  textarea::placeholder {
    color: var(--muted);
  }
  .bar,
  .picker {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .bar {
    justify-content: space-between;
    margin-top: 8px;
  }
  .picker {
    position: relative;
    border-radius: 5px;
    font-size: 12px;
    padding: 4px;
    min-width: 0;
  }
  .picker > span:nth-child(2) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .picker:hover {
    background: var(--panel);
  }
  .picker:focus-within {
    outline: 2px solid var(--accent);
  }
  .picker select {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
  }
  .picker option {
    color: var(--ink);
    background: var(--surface);
  }
  .agent-dot {
    width: 23px;
    height: 23px;
    display: grid;
    place-items: center;
    border-radius: 5px;
    background: var(--tint);
    color: var(--accent);
  }
  .send {
    width: 33px;
    height: 33px;
    border-radius: 7px;
    background: var(--ink);
    color: var(--bg);
    display: grid;
    place-items: center;
    flex: none;
  }
  .send:disabled {
    background: var(--panel);
    color: var(--muted);
    opacity: 1;
  }
  @media (hover: none) {
    .send,
    .picker {
      min-height: 44px;
    }
    .send {
      width: 44px;
    }
    textarea {
      font-size: 16px;
    }
  }
</style>
