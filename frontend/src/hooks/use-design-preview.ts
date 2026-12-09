"use client";

import { useMounted } from "@/hooks/use-mounted";
import { useThemeStore } from "@/stores/theme-store";

/** The browser preference only participates after SSR hydration. */
export function useDesignPreview() {
  const mounted = useMounted();
  const preview = useThemeStore((state) => state.designPreview);
  return mounted && preview;
}
