import { redirect } from "@sveltejs/kit";
import { consoleHref } from "#lib/workspaces.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ url }) => {
  redirect(307, consoleHref("chat", url.searchParams.get("id")));
};
