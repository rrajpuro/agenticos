import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { readJson } from "./http.ts";

afterEach(() => mock.restore());

test("shows the BFF email confirmation refusal and keeps its status and code", async () => {
  const fetchMock = spyOn(globalThis, "fetch");
  fetchMock.mockResolvedValueOnce(
    Response.json({ code: "EMAIL_CONFIRMATION_REQUIRED" }, { status: 403 }),
  );
  await expect(readJson("/auth/me")).rejects.toMatchObject({
    status: 403,
    code: "EMAIL_CONFIRMATION_REQUIRED",
    message: expect.stringContaining("Confirm your email"),
  });
});

test("keeps the backend reason when present, and attaches cookies only on the console origin", async () => {
  const fetchMock = spyOn(globalThis, "fetch");
  fetchMock.mockResolvedValueOnce(
    Response.json(
      { error: { code: "MFA_REQUIRED", message: "Verify this workspace." } },
      { status: 403 },
    ),
  );
  await expect(readJson("/orgs")).rejects.toMatchObject({
    status: 403,
    code: "MFA_REQUIRED",
    message: "Verify this workspace.",
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/orgs",
    expect.objectContaining({ credentials: "same-origin" }),
  );
  await expect(readJson("//example.test")).rejects.toThrow("Invalid API path");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
