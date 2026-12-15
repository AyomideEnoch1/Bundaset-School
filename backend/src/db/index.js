const fs = require("fs");
const path = require("path");
const { createJsonDriver } = require("./json-driver");
const { createPostgresDriver } = require("./postgres-driver");

function resolveLocalPaths() {
  const backendRoot = path.resolve(__dirname, "..", "..");
  const monorepoDbDir = path.resolve(backendRoot, "..", "database");
  const hasMonorepoDb = fs.existsSync(path.join(monorepoDbDir, "schema.sql"));

  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : hasMonorepoDb
    ? path.join(monorepoDbDir, "data")
    : path.join(backendRoot, "data");

  const uploadsDir = process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : hasMonorepoDb
    ? path.join(monorepoDbDir, "uploads")
    : path.join(backendRoot, "uploads");

  return { dataDir, uploadsDir };
}

function createDatabase() {
  const requestedDriver = (process.env.DB_DRIVER || "auto").toLowerCase();
  const databaseUrl = (process.env.DATABASE_URL || "").trim();
  const usePostgres =
    requestedDriver === "postgres" ||
    (requestedDriver === "auto" && Boolean(databaseUrl));

  if (usePostgres) {
    if (!databaseUrl) {
      throw new Error("DB_DRIVER=postgres requires DATABASE_URL to be set.");
    }
    const useSsl =
      process.env.DATABASE_SSL !== "false" &&
      !databaseUrl.includes("localhost") &&
      !databaseUrl.includes("127.0.0.1");
    return createPostgresDriver({ databaseUrl, useSsl });
  }

  return createJsonDriver(resolveLocalPaths());
}

module.exports = { createDatabase };
