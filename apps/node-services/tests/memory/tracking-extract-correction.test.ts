import { describe, expect, it, vi } from "vitest";
import {
  updateTrackingItems,
  type TrackingItemStore,
} from "../../src/memory/tracking-items.js";

const owner = { tenantId: "tenant_acme", ownerActorId: "actor_alice" };
const source = "evidence/2026-10-17/sessions/room_1.md";
const fields = {
  kind: "todo" as const,
  content: "Send pricing",
  due_at: null,
  due_text: "next week",
  source_ref: "S1",
};
const input = {
  owner,
  humanName: "Alice",
  date: "2026-10-17",
  sessions: [{ path: source, content: "Next week pricing" }],
};
function setup() {
  const apply = vi
    .fn<TrackingItemStore["apply"]>()
    .mockResolvedValue({ items: [], deleted: [] });
  const plan = vi.fn<TrackingItemStore["plan"]>().mockResolvedValue();
  return { apply, store: { list: async () => [], apply, plan } };
}
type Request = NonNullable<Parameters<typeof updateTrackingItems>[2]>;
/** Answers like the Memory model call: an answer its validator rejects is
 * asked again with the reason, here answered by the next reply. */
const corrected =
  (replies: Record<string, unknown>[], reasons: string[]): Request =>
  async ({ validate }) => {
    for (const reply of replies) {
      const reason = await validate?.(reply);
      if (!reason) return reply;
      reasons.push(reason);
    }
    throw new Error("every attempt was rejected");
  };

describe("Tracking Item extraction", () => {
  it("lets the model correct one item that cites an unknown Session", async () => {
    const { store, apply } = setup();
    const reasons: string[] = [];
    await updateTrackingItems(
      input,
      store,
      corrected(
        [
          {
            create: [fields, { ...fields, content: "Book", source_ref: "S9" }],
          },
          { create: [fields, { ...fields, content: "Book" }] },
        ],
        reasons,
      ),
    );
    expect(reasons).toEqual(["create[1]: Unknown Tracking Item source"]);
    expect(apply.mock.calls[0]![1].create.map((item) => item.content)).toEqual([
      "Send pricing",
      "Book",
    ]);
  });

  it("lets the model correct an empty due_text", async () => {
    const { store, apply } = setup();
    const reasons: string[] = [];
    await updateTrackingItems(
      input,
      store,
      corrected(
        [
          { create: [{ ...fields, due_text: "" }] },
          { create: [{ ...fields, due_text: null }] },
        ],
        reasons,
      ),
    );
    expect(reasons).toEqual(["create[0]: Invalid due_text"]);
    expect(apply.mock.calls[0]![1].create[0]!.due_text).toBeNull();
  });

  it("accepts a valid extraction on the first answer", async () => {
    const { store, apply } = setup();
    const reasons: string[] = [];
    await updateTrackingItems(
      input,
      store,
      corrected([{ create: [fields] }], reasons),
    );
    expect(reasons).toEqual([]);
    expect(apply.mock.calls[0]![1].create).toHaveLength(1);
  });
});
