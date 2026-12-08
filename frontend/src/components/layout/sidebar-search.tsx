"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMounted } from "@/hooks/use-mounted";

/** Opens the same command palette as the global keyboard shortcut. */
export function SidebarSearch({ expanded = false }: { expanded?: boolean }) {
  const t = useTranslations("common");
  const nav = useTranslations("nav");
  const mounted = useMounted();
  const mac = mounted && /Mac|iPhone|iPad/.test(navigator.platform);
  const shortcut = mac ? "⌘K" : t("searchShortcut");
  return (
    <button
      type="button"
      data-command-search
      onClick={() => window.dispatchEvent(new CustomEvent("command-palette:open"))}
      aria-label={expanded ? undefined : t("search")}
      // i18n-exempt: ARIA keyboard shortcut tokens are platform syntax, not translated labels
      aria-keyshortcuts="Meta+K Control+K"
      title={`${t("search")} (${shortcut})`}
      className="pressable-icon text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring touch-hit flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2"
    >
      <Search className="size-[18px]" strokeWidth={1.75} aria-hidden />
      {expanded && (
        <>
          <span className="min-w-0 flex-1 truncate text-start">{nav("searchJump")}</span>
          <kbd className="shrink-0 rounded border px-1 font-mono text-[10px]" aria-hidden>
            {shortcut}
          </kbd>
        </>
      )}
    </button>
  );
}
