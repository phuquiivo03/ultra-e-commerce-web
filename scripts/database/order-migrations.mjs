// This operator command installs only the reviewed P0/P1 order migrations and
// customer-details prerequisite. Other history differences still fail closed.
export const orderMigrationFiles = [
  "20261204120000_authorized_order_details.sql",
  "20261205064231_admin_order_management.sql",
  "20261205110605_admin_order_operations_p1.sql",
  "20261205120427_packing_submit_on_completion.sql",
  "20261206070852_manual_vietqr_bank_transfer.sql",
];

export function pendingOrderMigrations(history, localFiles) {
  const files = [...localFiles].sort();
  const versions = files.map((file) => file.split("_")[0]);
  if (
    files.some((file) => !/^\d{14}_[a-z0-9_]+\.sql$/.test(file)) ||
    new Set(versions).size !== versions.length ||
    new Set(history).size !== history.length
  ) {
    throw new Error(
      "Migration history contains invalid or duplicate versions.",
    );
  }
  for (const file of orderMigrationFiles) {
    if (!files.includes(file)) {
      throw new Error(`Required reviewed migration file is missing: ${file}`);
    }
  }
  const unknown = history.filter((version) => !versions.includes(version));
  if (unknown.length) {
    throw new Error(
      `Database contains migrations absent from this checkout: ${unknown.join(", ")}. Inspect before applying.`,
    );
  }
  const pending = files.filter((file) => !history.includes(file.split("_")[0]));
  const unexpected = pending.filter(
    (file) => !orderMigrationFiles.includes(file),
  );
  if (unexpected.length) {
    throw new Error(
      `Missing migrations outside the reviewed OMS prerequisites: ${unexpected.join(", ")}. Apply those dependencies separately before retrying.`,
    );
  }
  const applied = new Set(history);
  const expectedPrefix = versions.slice(0, applied.size);
  if (expectedPrefix.some((version) => !applied.has(version))) {
    throw new Error(
      "Database migration history has a gap before an already applied migration. Inspect before applying.",
    );
  }
  return pending;
}
