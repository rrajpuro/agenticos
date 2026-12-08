/** Same-origin JSON routes owned by the console BFF. Cookies stay in the browser. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export async function readJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!path.startsWith("/") || path.startsWith("//"))
    throw new Error("Invalid API path");
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch("/api" + path, {
    ...init,
    headers,
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body?.error;
    const message =
      typeof detail?.message === "string"
        ? detail.message
        : typeof body?.detail === "string"
          ? body.detail
          : response.status === 429
            ? "Too many attempts. Please wait before trying again."
            : "The request failed (" + response.status + ").";
    throw new ApiError(
      response.status,
      typeof detail?.code === "string" ? detail.code : "",
      message,
    );
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
