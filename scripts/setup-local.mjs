// Compatibility entry point: local development uses the Cloud dev project.
// Credentials in .env.local are never overwritten.
process.argv[2] = "status";
await import("./migrate-database.mjs");
