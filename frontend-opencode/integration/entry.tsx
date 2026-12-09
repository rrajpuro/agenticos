import "@/runtime/polyfills";
import { createEffect } from "solid-js";
import { render } from "solid-js/web";
import { AppBaseProviders, AppInterface } from "@/app";
import { loadInitialLocale } from "@/runtime/i18n/language";
import { KeyboardInsets } from "@/runtime/platform/keyboard";
import { PlatformProvider } from "@/runtime/platform/platform";
import { createWebPlatform } from "@/runtime/platform/web";
import { ServerConnection } from "@/runtime/server/registry";
import { sessionHref } from "@/shell/routes/session";
import { useTabs } from "@/shell/tabs/tabs";
import { stripBasePath, withBasePath } from "@/runtime/platform/base-path";
import pkg from "../../package.json";
import { createAgenticOSAdapter, openCodeSessionId } from "./adapter";
import { agenticOS, bind } from "./binding";
import { loadPlatformBranding } from "./platform-brand";

function DraftHandoff(props: {
  server: ServerConnection.Key;
  project: string | null;
}) {
  const tabs = useTabs();
  let consumed = false;
  createEffect(() => {
    if (consumed || !tabs.ready()) return;
    consumed = true;
    void tabs.newDraft({
      server: props.server,
      directory: agenticOS().projectDirectory(props.project),
    });
  });
  return null;
}

async function start(root: HTMLElement) {
  const adapter = await createAgenticOSAdapter();
  bind(adapter);
  const server: ServerConnection.Http = {
    type: "http",
    http: { url: adapter.serverUrl },
  };
  const key = ServerConnection.key(server);
  const url = new URL(location.href);
  const home = stripBasePath(url.pathname) === "/";
  const requested = home ? url.searchParams.get("id") : null;
  const project = home ? url.searchParams.get("project") : null;
  if (requested)
    history.replaceState(
      null,
      "",
      withBasePath(sessionHref(key, openCodeSessionId(requested))),
    );
  // A persisted URL in the previous workspace cannot open its session in this one.
  const serverPath = withBasePath("/server/");
  if (
    location.pathname.startsWith(serverPath) &&
    !location.pathname.startsWith(withBasePath(sessionHref(key, "")))
  ) {
    location.replace(withBasePath("/"));
    return;
  }

  const web = createWebPlatform(pkg.version);
  const locale = await loadInitialLocale();
  render(
    () => (
      <PlatformProvider value={{ ...web.platform, fetch: adapter.fetch }}>
        <AppBaseProviders locale={locale}>
          <AppInterface canonicalLocalServer={key} servers={[server]}>
            <KeyboardInsets />
            {home && !requested && (
              <DraftHandoff server={key} project={project} />
            )}
          </AppInterface>
        </AppBaseProviders>
      </PlatformProvider>
    ),
    root,
  );

  window.addEventListener("pagehide", () => adapter.dispose(), { once: true });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
}

const root = document.getElementById("root");
if (root && !root.dataset.opencodeMounted) {
  root.dataset.opencodeMounted = "true";
  void loadPlatformBranding();
  void start(root).catch((error: unknown) => {
    const message = document.createElement("p");
    message.setAttribute("role", "alert");
    message.textContent =
      error instanceof Error ? error.message : "Could not open this workspace.";
    const back = document.createElement("a");
    back.href = "/classic";
    back.textContent = "Return to Classic";
    root.replaceChildren(message, back);
  });
}
