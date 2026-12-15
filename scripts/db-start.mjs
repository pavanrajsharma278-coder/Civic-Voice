import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const dataDir = path.resolve(process.cwd(), ".pgdata");
const isInitialized = fs.existsSync(path.join(dataDir, "PG_VERSION"));

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "civicvoice",
  password: "civicvoice_dev_pw",
  port: 5432,
  persistent: true,
});

async function main() {
  if (!isInitialized) {
    console.log("[Civic Voice DB] Initializing local PostgreSQL data directory...");
    await pg.initialise();
  }

  console.log("[Civic Voice DB] Starting embedded PostgreSQL on 127.0.0.1:5432...");
  await pg.start();

  try {
    await pg.createDatabase("civic_voice");
    console.log("[Civic Voice DB] Created database 'civic_voice'.");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!message.toLowerCase().includes("already exists")) {
      console.log("[Civic Voice DB] Database check:", message);
    }
  }

  console.log("[Civic Voice DB] PostgreSQL is READY at postgresql://civicvoice:civicvoice_dev_pw@127.0.0.1:5432/civic_voice");

  const shutdown = async () => {
    console.log("\n[Civic Voice DB] Shutting down embedded PostgreSQL...");
    try {
      await pg.stop();
    } catch {
      // ignore on exit
    }
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[Civic Voice DB] Failed to start PostgreSQL:", err);
  process.exit(1);
});
