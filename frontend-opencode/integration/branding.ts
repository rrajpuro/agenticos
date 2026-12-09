export interface PlatformBranding {
  appName: string;
  logoUrl: string;
  faviconUrl: string;
}

export const builtInBranding: PlatformBranding = {
  appName: "AgenticOS",
  logoUrl: "/apple-icon",
  faviconUrl: "/icon",
};

function markUrl(kind: "logo" | "favicon", version: unknown, fallback: string) {
  return typeof version === "number" &&
    Number.isSafeInteger(version) &&
    version >= 0
    ? `/api/branding/mark/${kind}?v=${version}`
    : fallback;
}

export async function readBranding(
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<PlatformBranding> {
  try {
    const response = await request("/api/branding", {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return builtInBranding;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object") return builtInBranding;

    return {
      appName:
        "app_name" in data &&
        typeof data.app_name === "string" &&
        data.app_name.trim()
          ? data.app_name.trim()
          : builtInBranding.appName,
      logoUrl: markUrl(
        "logo",
        "logo_version" in data && data.logo_version,
        builtInBranding.logoUrl,
      ),
      faviconUrl: markUrl(
        "favicon",
        "favicon_version" in data && data.favicon_version,
        builtInBranding.faviconUrl,
      ),
    };
  } catch {
    // The console can still open under its built-in identity while branding is unavailable.
    return builtInBranding;
  }
}

export const helpUrl = "https://vstorm-co.github.io/agenticos/resources/";
