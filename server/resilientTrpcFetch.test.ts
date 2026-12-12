import { describe, expect, it } from "vitest";
import { hasInvalidTrpcShape } from "../client/src/lib/resilientTrpcFetch";

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
  });

describe("tRPC response validation", () => {
  it("accepts single and batched tRPC envelopes", async () => {
    await expect(
      hasInvalidTrpcShape(json({ result: { data: { json: true } } }))
    ).resolves.toBe(false);
    await expect(
      hasInvalidTrpcShape(
        json([
          { result: { data: { json: true } } },
          { error: { json: { message: "Denied" } } },
        ])
      )
    ).resolves.toBe(false);
  });

  it("rejects HTML, empty batches, and incomplete envelopes", async () => {
    await expect(
      hasInvalidTrpcShape(
        new Response("<html>Gateway error</html>", {
          headers: { "content-type": "text/html" },
        })
      )
    ).resolves.toBe(true);
    await expect(hasInvalidTrpcShape(json([]))).resolves.toBe(true);
    await expect(hasInvalidTrpcShape(json({}))).resolves.toBe(true);
  });
});
