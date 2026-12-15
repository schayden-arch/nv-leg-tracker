import { readFileSync } from "node:fs";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const SSL_QUERY_KEYS = ["sslmode", "ssl", "sslcert", "sslkey", "sslrootcert", "sslnegotiation", "uselibpqcompat"];

export function configuredCertificate() {
  const inline = (process.env.DATABASE_CA || "").trim();
  if (inline) return inline;
  const path = (process.env.PGSSLROOTCERT || "").trim();
  if (!path) return "";
  return readFileSync(path, "utf8");
}

export function pgClientConfig(connectionString, ca = configuredCertificate()) {
  const connection = connectionString.trim();
  if (isLocalConnection(connection)) return { connectionString: connection };
  const certificate = ca.trim();
  return {
    connectionString: withoutSslQuery(connection),
    ssl: certificate ? { rejectUnauthorized: true, ca: certificate } : { rejectUnauthorized: true },
  };
}

function isLocalConnection(connectionString) {
  if (connectionString.startsWith("/")) return true;
  const host = connectionHost(connectionString);
  if (host == null) return false;
  if (host === "" || host.startsWith("/")) return true;
  return LOCAL_HOSTS.has(host);
}

function connectionHost(connectionString) {
  try {
    return decodeURIComponent(new URL(connectionString).hostname.replace(/^\[|\]$/g, "")).toLowerCase();
  } catch {
    const match = connectionString.match(/(?:^|\s)host=(\S+)/i);
    return match ? match[1].toLowerCase() : null;
  }
}

function withoutSslQuery(connectionString) {
  let url;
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
