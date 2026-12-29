import { describe, expect, it } from "vitest";
import { matchPhotos, photoUrl } from "../lib/pilgrim-photos";

describe("matchPhotos", () => {
  const account = { id: "u1", email: "Ana@Example.com", photo: "https://x/a" };
  it("gives the photo to the person with the account's email", () => {
    expect(
      matchPhotos(
        [{ user_id: "u1", pilgrims: [{ id: "p1", email: "b@example.com" }, { id: "p2", email: " ana@example.com " }] }],
        [account],
      ),
    ).toEqual({ p2: "https://x/a" });
  });
  it("shows nobody when the account registered someone else", () => {
    expect(
      matchPhotos([{ user_id: "u1", pilgrims: [{ id: "p1", email: null }] }], [account]),
    ).toEqual({});
    expect(
      matchPhotos([{ user_id: "u1", pilgrims: [{ id: "p1", email: null }] }], [{ ...account, email: null }]),
    ).toEqual({});
  });
  it("only takes secure links", () => {
    expect(photoUrl("javascript:alert(1)")).toBeNull();
    expect(photoUrl("https://x/a")).toBe("https://x/a");
  });
});
