import type { BulkResult } from "./operations";
import { safeOperationError } from "./operations";

/** Independent RPC transactions, at most four in flight, deterministic results. */
export async function runOrderBatch(
  rows: { id: string; version: number }[],
  mutate: (row: {
    id: string;
    version: number;
  }) => Promise<{ error: { code?: string; message: string } | null }>,
): Promise<BulkResult> {
  if (
    !rows.length ||
    rows.length > 50 ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  )
    throw new Error("INVALID_BATCH");
  const outcomes: { kind: keyof BulkResult; id: string; reason?: string }[] =
    [];
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, rows.length) }, async () => {
      for (;;) {
        const i = cursor++;
        if (i >= rows.length) return;
        const row = rows[i];
        try {
          const { error } = await mutate(row);
          outcomes[i] = error
            ? {
                kind: [
                  "INVALID_TRANSITION",
                  "ORDER_CONFLICT",
                  "BANK_PAYMENT_REQUIRED",
                ].includes(error.message)
                  ? "skipped"
                  : "failed",
                id: row.id,
                reason: safeOperationError(error),
              }
            : { kind: "successful", id: row.id };
        } catch {
          outcomes[i] = {
            kind: "failed",
            id: row.id,
            reason:
              "Chưa xác nhận kết quả. Hãy làm mới để kiểm tra trạng thái đơn.",
          };
        }
      }
    }),
  );
  const result: BulkResult = { successful: [], skipped: [], failed: [] };
  for (const o of outcomes)
    if (o.kind === "successful") result.successful.push({ id: o.id });
    else result[o.kind].push({ id: o.id, reason: o.reason! });
  return result;
}
