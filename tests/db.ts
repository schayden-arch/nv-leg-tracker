import pg from "pg";

const NAME = /^[a-z][a-z0-9_]*$/;

export function testAdminUrl(): string {
  const url = process.env.TEST_DATABASE_URL?.trim();
  if (!url) throw new Error("TEST_DATABASE_URL is not set");
  return url;
}

export function databaseUrl(name: string): string {
  if (!NAME.test(name)) throw new Error("bad database name");
  const url = new URL(testAdminUrl());
  url.pathname = `/${name}`;
  return url.toString();
}

async function admin(): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: testAdminUrl() });
  await client.connect();
  return client;
}

export async function recreateDatabase(name: string): Promise<void> {
  if (!NAME.test(name)) throw new Error("bad database name");
  const client = await admin();
  try {
    await client.query(`drop database if exists ${name} with (force)`);
    await client.query(`create database ${name}`);
  } finally {
    await client.end();
  }
}

export async function dropDatabase(name: string): Promise<void> {
  if (!NAME.test(name)) throw new Error("bad database name");
  const client = await admin();
  try {
    await client.query(`drop database if exists ${name} with (force)`);
  } finally {
    await client.end();
  }
}
