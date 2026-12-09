import test from "node:test";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import {
  orderMigrationFiles,
  pendingOrderMigrations,
} from "../scripts/database/order-migrations.mjs";

// Rehearse the historical OMS upgrade against the migration set available then.
// Later features must not be treated as already applied OMS prerequisites.
const files = (await readdir("supabase/migrations"))
  .filter((file) => file.endsWith(".sql") && file.split("_")[0] <= orderMigrationFiles.at(-1).split("_")[0])
  .sort();
const versions = files.map((file) => file.split("_")[0]);
const base = files
  .filter((file) => !orderMigrationFiles.includes(file))
  .map((file) => file.split("_")[0]);

test("OMS upgrade includes its missing customer-details prerequisite in order", () => {
  assert.deepEqual(pendingOrderMigrations(base, files), orderMigrationFiles);
});

test("OMS upgrade preserves an already applied prerequisite", () => {
  const history = [...base, orderMigrationFiles[0].split("_")[0]];
  assert.deepEqual(pendingOrderMigrations(history, files), [
    ...orderMigrationFiles.slice(1),
  ]);
});

test("OMS upgrade is a no-op when both migrations are already applied", () => {
  assert.deepEqual(pendingOrderMigrations(versions, files), []);
});

test("P1 deployments install only the pending packing-submit follow-up", () => {
  const followUp = orderMigrationFiles.at(-1);
  const history = versions.filter(
    (version) => version !== followUp.split("_")[0],
  );
  assert.deepEqual(pendingOrderMigrations(history, files), [followUp]);
});

test("missing RBAC or other foundation migrations cannot be installed implicitly", () => {
  const history = base.filter((version) => version !== "20261202093616");
  assert.throws(
    () => pendingOrderMigrations(history, files),
    /outside the reviewed OMS prerequisites: 20261202093616_rbac_foundation.sql/,
  );
});

test("unknown remote or unrelated pending local migrations stop the upgrade", () => {
  assert.throws(
    () => pendingOrderMigrations([...base, "20261206120000"], files),
    /absent from this checkout/,
  );
  assert.throws(
    () =>
      pendingOrderMigrations(base, [...files, "20261206120000_unrelated.sql"]),
    /outside the reviewed OMS prerequisites/,
  );
});

test("OMS cannot conceal a missing prerequisite in migration history", () => {
  const history = [...base, orderMigrationFiles[1].split("_")[0]];
  assert.throws(() => pendingOrderMigrations(history, files), /has a gap/);
});

test("missing reviewed files and duplicate versions stop the upgrade", () => {
  assert.throws(
    () =>
      pendingOrderMigrations(
        base,
        files.filter((file) => file !== orderMigrationFiles[0]),
      ),
    /Required reviewed migration file is missing/,
  );
  assert.throws(
    () => pendingOrderMigrations([...base, base[0]], files),
    /duplicate versions/,
  );
  assert.throws(
    () => pendingOrderMigrations(base, [...files, "20261204120000_other.sql"]),
    /duplicate versions/,
  );
});
