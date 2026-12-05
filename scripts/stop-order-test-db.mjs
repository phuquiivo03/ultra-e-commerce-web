import { readFile, unlink } from "node:fs/promises";
import { basename } from "node:path";
import { spawnSync } from "node:child_process";
const directory = (
  await readFile("/tmp/machmo-oms-test-cluster", "utf8")
).trim();
if (!basename(directory).startsWith("machmo-oms-pg-"))
  throw Error("Unexpected test cluster path");
const binary =
  process.env.MACHMO_PG_BIN ?? "/opt/homebrew/opt/postgresql@17/bin";
const result = spawnSync(
  `${binary}/pg_ctl`,
  ["-D", directory, "-m", "fast", "-w", "stop"],
  { stdio: "inherit" },
);
if (result.status !== 0)
  throw Error("Could not stop the isolated test cluster");
await unlink("/tmp/machmo-oms-test-cluster");
console.log("Stopped the test cluster. Its temporary files were preserved.");
