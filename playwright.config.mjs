const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";

export default {
  baseURL: process.env.E2E_BASE || "http://127.0.0.1:3010",
  executablePath: chrome,
  headless: true,
  viewport: { width: 1440, height: 900 },
};
