import { describe, expect, it } from "vitest";
import { hasPesapalError } from "./lib/pesapal";

describe("PesaPal response handling", () => {
  it("accepts the null-filled error object returned with successful payments", () => {
    expect(hasPesapalError({ error_type: null, code: null, message: null })).toBe(false);
  });

  it("still rejects genuine PesaPal errors", () => {
    expect(hasPesapalError({ code: "invalid_request", message: "Bad request" })).toBe(true);
  });
});
