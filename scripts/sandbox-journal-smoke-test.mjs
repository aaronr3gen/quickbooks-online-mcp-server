import { spawn } from "node:child_process";

const required = [
  "QUICKBOOKS_CLIENT_ID",
  "QUICKBOOKS_CLIENT_SECRET",
  "QUICKBOOKS_REFRESH_TOKEN",
  "QUICKBOOKS_REALM_ID",
];

const missing = required.filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Missing required sandbox env vars: ${missing.join(", ")}`);
  process.exit(1);
}

const child = spawn(process.execPath, ["dist/index.js"], {
  stdio: ["pipe", "pipe", "inherit"],
  env: {
    ...process.env,
    QUICKBOOKS_ENVIRONMENT: process.env.QUICKBOOKS_ENVIRONMENT || "sandbox",
    SAFE_MODE: process.env.SAFE_MODE || "true",
    ENABLE_QBO_WRITES: process.env.ENABLE_QBO_WRITES || "false",
  },
});

function request(id, method, params = {}) {
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
}

child.stdout.on("data", (data) => {
  process.stdout.write(data);
});

request(1, "initialize", {
  protocolVersion: "2024-11-05",
  capabilities: {},
  clientInfo: { name: "qbo-journal-smoke-test", version: "1.0.0" },
});
request(2, "tools/call", { name: "list_accounts", arguments: { params: {} } });

setTimeout(() => {
  child.kill();
}, 10000);
