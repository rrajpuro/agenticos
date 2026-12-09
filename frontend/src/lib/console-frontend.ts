/** Frontend selection is a browser preference. Authentication remains with the AgenticOS BFF. */
export const FRONTEND_COOKIE = "agenticos-frontend";
export const OPENCODE_ENTRY = "/open-opencode";
export const CLASSIC_ENTRY = "/classic";
export const OPENCODE_BASE = "/opencode/";

/** Forward only the supported conversation, project draft or new-chat address. */
export function chatHandoff(path: string, search: URLSearchParams): string {
  for (const key of ["project", "id", "new"]) {
    const value = search.get(key);
    if (value) return `${path}?${new URLSearchParams({ [key]: value })}`;
  }
  return path;
}

export function switchConsole(openCode: boolean) {
  const { pathname, search } = window.location;
  const params = pathname.replace(/\/+$/, "").endsWith("/chat")
    ? new URLSearchParams(search)
    : new URLSearchParams();
  window.location.assign(chatHandoff(openCode ? OPENCODE_ENTRY : CLASSIC_ENTRY, params));
}
