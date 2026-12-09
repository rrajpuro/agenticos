import { For, Show } from "solid-js";
import { useLocation } from "@solidjs/router";
import { Menu } from "@opencode/ui/menu";
import { Icon } from "@opencode/ui/icon";
import { SidebarAction } from "@/shell/titlebar/sidebar-action";
import { useTabs } from "@/shell/tabs/tabs";
import { conversationId } from "./adapter";
import { agenticOS } from "./binding";

export function WorkspaceActions() {
  const adapter = agenticOS();
  const route = useLocation();
  const tabs = useTabs();
  const returnToClassic = () => {
    const id = route.pathname.match(/\/session\/([^/]+)$/)?.[1];
    const target = new URL("/classic", location.origin);
    if (id) target.searchParams.set("id", conversationId(id));
    const draft = new URLSearchParams(route.search).get("draftId");
    const directory =
      draft &&
      tabs.store.find((tab) => tab.type === "draft" && tab.draftID === draft);
    if (
      directory &&
      directory.type === "draft" &&
      directory.directory.startsWith("/projects/")
    ) {
      const project = directory.directory.split("/").at(-1);
      if (project && adapter.projectDirectory(project) === directory.directory)
        target.searchParams.set("project", project);
    }
    location.assign(target);
  };
  return (
    <>
      <Menu>
        <Menu.Trigger class="flex h-8 w-full items-center gap-2 rounded-[6px] px-2 hover:bg-v2-background-bg-layer-02">
          <Icon name="folder" />
          <span class="min-w-0 flex-1 truncate text-left">
            {adapter.organization.name}
          </span>
          <Icon name="chevron-down" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content>
            <For each={adapter.organizations}>
              {(org) => (
                <Menu.Item onSelect={() => adapter.switchOrganization(org.id)}>
                  <span>{org.name}</span>
                  <Show when={org.id === adapter.organization.id}>
                    <Icon name="check" />
                  </Show>
                </Menu.Item>
              )}
            </For>
          </Menu.Content>
        </Menu.Portal>
      </Menu>
      <SidebarAction
        action="agenticos-projects"
        icon="folder"
        label="Projects"
        keybind={[]}
        onClick={() => location.assign("/projects")}
      />
      <SidebarAction
        action="agenticos-inbox"
        icon="notifications"
        label="Inbox"
        keybind={[]}
        onClick={() => location.assign("/inbox")}
      />
      <SidebarAction
        action="agenticos-settings"
        icon="settings-gear"
        label="Settings"
        keybind={[]}
        onClick={() => location.assign("/settings")}
      />
      <SidebarAction
        action="agenticos-classic"
        icon="arrow-left"
        label="Return to Classic"
        keybind={[]}
        onClick={returnToClassic}
      />
    </>
  );
}
