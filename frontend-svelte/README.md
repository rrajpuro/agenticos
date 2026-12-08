# Svelte console

This SvelteKit app serves sign-in, workspace selection and chat under `/svelte`. It uses the existing AgenticOS backend and the Classic frontend's same-origin `/api` routes. Both clients share the browser's HttpOnly session cookies and the lock that coordinates token rotation. The WebSocket access token stays in memory.

## Run locally

Use Bun 1.3.5 and Node 22.17 or later. From this directory, run:

```sh
bun install --frozen-lockfile
bun run check
bun test
bun run build
HOST=127.0.0.1 PORT=13001 ORIGIN=https://your-console-host node build
```

To iterate with Vite, replace the build and launch commands with `bun run dev --host 127.0.0.1 --port 13001`. In either mode, open the browser at the existing console origin. Route `/svelte` and `/svelte/*` on that origin to port 13001, preserving the path. Leave `/api/*` and the Classic routes on the Classic server. Chat connects to the deployment's WebSocket URL from `/api/public/endpoints`.

Set `SVELTE_FRONTEND_ENABLED=true` on the Classic frontend and restart it to show the switch. Open `/svelte/login` or `/svelte/chat` directly to use the new client. Choose **Return to Classic** to switch back. The browser remembers your frontend choice.

## Supported screens

- **Sign in** with a password and, when required, an authenticator or recovery code. SSO, registration, password recovery and MFA enrollment use Classic.
- **Choose a workspace** when several memberships are available and the browser has no saved valid choice. A single workspace opens automatically. Selecting a workspace in chat updates the preference Classic uses.
- **Chat** with an agent and revisit conversations. Links using `/svelte/chat?id=<conversation-id>` retain the conversation through password sign-in and initial workspace selection. Switching workspaces leaves the previous conversation.

This first slice uses English. Other console routes and languages remain available in Classic.

## Check switching between frontends

The opt-in Chromium tests check a saved conversation across both frontend switches and start a new chat to verify that its first reply stays on screen after reload. Use a development workspace with English console labels and a password-enabled test account. Set these environment variables before running the tests:

- `E2E_BASE_URL` is the public console origin, including its port.
- `E2E_WORKSPACE` is the name of the test workspace. `E2E_CHAT_ID` is a saved conversation in that workspace with a recent plain-text user message.
- `E2E_OWNER_EMAIL` and `E2E_OWNER_PASSWORD` are the test account's credentials.
- `E2E_SVELTE_AGENT` selects the test agent for the new conversation. It defaults to `Local Stub`. The agent must be able to reply with the exact marker in the prompt.

From `frontend/`, with its dependencies and Chromium installed, run:

```sh
bunx playwright test --config playwright.svelte.config.ts
```

For a local stack with a private test certificate, set `E2E_INSECURE_TLS=1`.
