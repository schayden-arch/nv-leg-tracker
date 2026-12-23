// Makes the value for OWNER_PASSWORD_HASH. Asks for the password so it never lands in
// your shell history, and prints the hash plus a fresh SESSION_SECRET.
//   node scripts/hash-password.mjs
import { randomBytes, scryptSync } from "node:crypto";
import { stdin, stdout } from "node:process";

function ask(label) {
  return new Promise((resolve) => {
    stdout.write(label);
    let value = "";
    const raw = Boolean(stdin.isTTY);
    if (raw) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const done = () => {
      if (raw) stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stdout.write("\n");
      resolve(value);
    };
    function onData(chunk) {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") return done();
        if (char === "\u0003") process.exit(1);
        if (char === "\u007f") value = value.slice(0, -1);
        else value += char;
      }
    }
    stdin.on("data", onData);
  });
}

const password = await ask("New password (12 characters or more, nothing shows as you type): ");
if (password.length < 12) {
  console.error("Use at least 12 characters.");
  process.exit(1);
}
const salt = randomBytes(16);
const key = scryptSync(password.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 256 * 32768 * 8 });
console.log(`OWNER_PASSWORD_HASH=scrypt:32768:8:1:${salt.toString("base64url")}:${key.toString("base64url")}`);
console.log(`SESSION_SECRET=${randomBytes(48).toString("base64url")}`);
