import { expect, test } from "bun:test";
import { builtInBranding, readBranding } from "../integration/branding";

test("loads the public deployment identity with same-origin versioned artwork", async () => {
  const branded = await readBranding(async (url, init) => {
    expect(url).toBe("/api/branding");
    expect(init.cache).toBe("no-store");
    return Response.json({
      app_name: "Research Studio",
      logo_version: 0,
      favicon_version: 18,
    });
  });

  expect(branded).toEqual({
    appName: "Research Studio",
    logoUrl: "/api/branding/mark/logo?v=0",
    faviconUrl: "/api/branding/mark/favicon?v=18",
  });
});

test("resolves independent overrides and keeps unknown artwork on this deployment", async () => {
  const faviconOnly = await readBranding(async () =>
    Response.json({
      app_name: null,
      logo_version: "https://example.com/logo",
      favicon_version: 4,
    }),
  );
  expect(faviconOnly).toEqual({
    ...builtInBranding,
    faviconUrl: "/api/branding/mark/favicon?v=4",
  });

  const nameOnly = await readBranding(async () =>
    Response.json({
      app_name: "Research Studio",
      logo_version: -1,
      favicon_version: 1.5,
    }),
  );
  expect(nameOnly).toEqual({ ...builtInBranding, appName: "Research Studio" });
});

test("uses the AgenticOS identity when branding is unconfigured, malformed, or unavailable", async () => {
  for (const payload of [
    null,
    [],
    {},
    { app_name: "  ", logo_version: null, favicon_version: null },
  ]) {
    expect(await readBranding(async () => Response.json(payload))).toEqual(
      builtInBranding,
    );
  }
  expect(
    await readBranding(
      async () => new Response("unavailable", { status: 503 }),
    ),
  ).toEqual(builtInBranding);
  expect(
    await readBranding(async () =>
      Promise.reject(new TypeError("network unavailable")),
    ),
  ).toEqual(builtInBranding);
});
