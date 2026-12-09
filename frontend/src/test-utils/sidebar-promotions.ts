import { vi } from "vitest";

import type { useSidebarPromotions } from "@/hooks/use-sidebar-promotions";
import type { SidebarPromotionsRead } from "@/lib/sidebar-promotions-api";

export function sidebarPromotions(
  items: SidebarPromotionsRead["items"] = [],
): ReturnType<typeof useSidebarPromotions> {
  return {
    data: {
      user_id: "member",
      organization_id: "workspace-1",
      server_time: "2026-12-08T10:00:00Z",
      refresh_at: null,
      items,
    },
    error: null,
    dismissDesktop: vi.fn(),
    dismissOnboarding: vi.fn(),
    dismissingDesktop: false,
    dismissingOnboarding: false,
    onboardingError: false,
  };
}
