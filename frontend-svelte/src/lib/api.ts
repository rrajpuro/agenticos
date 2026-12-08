import { ApiError, readJson } from "./http.ts";
import { session } from "./session.svelte.ts";

export { ApiError } from "./http.ts";

/** Send the active tenant on every request, and discard answers from a previous selection. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const organization = session.activeOrg?.id;
  if (!session.user || !organization)
    throw new Error("Select a workspace to continue.");
  const revision = session.revision;
  const headers = new Headers(init.headers);
  headers.set("X-Organization-Id", organization);
  const send = () => readJson<T>(path, { ...init, headers });
  let data: T;
  try {
    data = await send();
  } catch (error) {
    if (
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      revision !== session.revision
    )
      throw error;
    // /auth/me restores the HttpOnly session under the shared refresh lock.
    await session.accessToken();
    if (revision !== session.revision)
      throw new Error("Your workspace changed.");
    data = await send();
  }
  if (revision !== session.revision) throw new Error("Your workspace changed.");
  return data;
}
