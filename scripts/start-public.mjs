import { spawn } from "node:child_process";

function startProc(label, cmd, args) {
  const proc = spawn(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  proc.on("exit", (code) => {
    console.log(`[${label}] exited with code ${code}`);
  });
  return proc;
}

console.log("Starting Civic Voice PostgreSQL, Production Server, and Public HTTPS Tunnel...");
const db = startProc("DB", "node", ["scripts/db-start.mjs"]);

setTimeout(() => {
  const web = startProc("WEB", "npx", ["next", "start", "-p", "3000", "-H", "127.0.0.1"]);
  setTimeout(() => {
    const tunnel = startProc("TUNNEL", "node", ["scripts/tunnel-start.mjs"]);
    const cleanup = () => {
      tunnel.kill();
      web.kill();
      db.kill();
      process.exit(0);
    };
    process.on("SIGINT", cleanup);
    process.on("SIGTERM", cleanup);
  }, 2500);
}, 3000);
