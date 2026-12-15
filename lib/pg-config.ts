import { readFileSync } from "node:fs";
import type pg from "pg";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const SSL_QUERY_KEYS = ["sslmode", "ssl", "sslcert", "sslkey", "sslrootcert", "sslnegotiation", "uselibpqcompat"];

export function configuredCertificate(): string {
  const inline = process.env.DATABASE_CA?.trim() || "";
  if (inline) return inline;
  const path = process.env.PGSSLROOTCERT?.trim() || "";
  if (!path) return "";
  return readFileSync(path, "utf8");
}

export function postgresConfig(connectionString: string, ca = configuredCertificate()): pg.PoolConfig {
  const connection = connectionString.trim();
  if (isLocalConnection(connection)) return { connectionString: connection, max: 8 };
  const certificate = ca.trim();
  return {
    connectionString: withoutSslQuery(connection),
    ssl: certificate ? { rejectUnauthorized: true, ca: certificate } : { rejectUnauthorized: true },
    max: 8,
  };
}

function isLocalConnection(connectionString: string): boolean {
  if (connectionString.startsWith("/")) return true;
  const host = connectionHost(connectionString);
  if (host == null) return false;
  if (host === "" || host.startsWith("/")) return true;
  return LOCAL_HOSTS.has(host);
}

function connectionHost(connectionString: string): string | null {
  try {
    return decodeURIComponent(new URL(connectionString).hostname.replace(/^\[|\]$/g, "")).toLowerCase();
  } catch {
    const match = connectionString.match(/(?:^|\s)host=(\S+)/i);
    return match ? match[1].toLowerCase() : null;
  }
}

function withoutSslQuery(connectionString: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return connectionString;
  }
  let changed = false;
  for (const key of SSL_QUERY_KEYS) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  return changed ? url.href : connectionString;
}
