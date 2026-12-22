import type { Pool } from "pg"
import { describe, expect, it, vi } from "vitest"
import { processResults } from "./batch-operations.js"

const mocks = vi.hoisted(() => ({
  results: vi.fn(),
  applyUpdate: vi.fn(),
  storeFailure: vi.fn(),
}))

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      batches: {
        retrieve: vi.fn().mockResolvedValue({
          processing_status: "ended",
          request_counts: { succeeded: 5 },
        }),
        results: mocks.results,
      },
    }
  },
}))

vi.mock("../checkpoint-utils.js", () => ({
  loadCheckpoint: vi.fn().mockReturnValue(null),
  saveCheckpoint: vi.fn(),
}))
vi.mock("../cache.js", () => ({ rebuildDeathCaches: vi.fn() }))
vi.mock("newrelic", () => ({ default: { recordCustomEvent: vi.fn() } }))
vi.mock("./actor-updater.js", () => ({ applyUpdate: mocks.applyUpdate }))
vi.mock("./failure-recovery.js", () => ({ storeFailure: mocks.storeFailure }))

describe("Opus-compatible batch results", () => {
  it("uses text after thinking and the returned model, rejecting bad results before actor updates", async () => {
    const json = '{"cause":"Example cause"}'
    const fixture = (id: number, model: string, stop_reason: string, text: string) => ({
      custom_id: `actor-${id}`,
      result: {
        type: "succeeded",
        message: {
          model,
          stop_reason,
          content: [{ type: "thinking" }, { type: "text", text }],
        },
      },
    })
    mocks.results.mockResolvedValue([
      fixture(1, "claude-opus-5-5", "end_turn", json),
      fixture(2, "claude-opus-4-5-20251101", "end_turn", json),
      fixture(3, "claude-opus-5-5", "max_tokens", json),
      fixture(4, "claude-opus-5-5", "refusal", json),
      fixture(5, "claude-opus-5-5", "end_turn", '{"cause":"Incomplete",}'),
    ])

    const db = {} as Pool
    const result = await processResults(db, "fixture")
    expect(result.stats).toMatchObject({ succeeded: 2, errored: 3 })

    expect(mocks.applyUpdate).toHaveBeenCalledTimes(2)
    for (const [index, source] of ["claude-opus-5.5-batch", "claude-opus-4.5-batch"].entries()) {
      expect(mocks.applyUpdate).toHaveBeenNthCalledWith(
        index + 1,
        db,
        index + 1,
        expect.objectContaining({ cause: "Example cause" }),
        "fixture",
        expect.any(Object),
        json,
        source
      )
    }
    expect(mocks.storeFailure).toHaveBeenCalledTimes(3)
    expect(mocks.storeFailure.mock.calls[0][4]).toBe("")
    expect(mocks.storeFailure.mock.calls[1][4]).toBe("")
  })
})
