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

The opt-in Chromium journey signs in to a running stack and verifies the same saved message in Svelte, Classic and Svelte again. Set `E2E_BASE_URL` to the public console origin, including its port, and `E2E_CHAT_ID` to a seeded chat with a recent plain-text user message. Provide the test account's `E2E_OWNER_EMAIL` and `E2E_OWNER_PASSWORD` through the environment. Use a password-enabled account with English console labels. Set `E2E_WORKSPACE` to the workspace name if the chat belongs to a different workspace than the account default.

From `frontend/`, with its dependencies and Chromium installed, run:

```sh
bunx playwright test --config playwright.svelte.config.ts
```

For a local stack with a private test certificate, set `E2E_INSECURE_TLS=1`.
