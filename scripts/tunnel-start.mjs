import fs from "node:fs";
import { bin, install, Tunnel } from "cloudflared";

async function main() {
  if (!fs.existsSync(bin)) {
    console.log("[Civic Voice Tunnel] Downloading cloudflared binary...");
    await install(bin);
  }

  console.log("[Civic Voice Tunnel] Opening public HTTPS tunnel to http://127.0.0.1:3000 ...");
  const t = Tunnel.quick("http://127.0.0.1:3000");

  t.on("url", (url) => {
    console.log(`\n[Civic Voice Tunnel] PUBLIC_URL=${url}\n`);
  });

  t.on("connected", (conn) => {
    console.log(`[Civic Voice Tunnel] Connected edge: ${conn.location} (${conn.ip})`);
  });

  t.on("error", (err) => {
    console.error("[Civic Voice Tunnel] Error:", err);
  });

  t.on("exit", (code) => {
    console.log(`[Civic Voice Tunnel] Exited with code ${code}`);
    process.exit(code ?? 0);
  });

  const shutdown = () => {
    console.log("\n[Civic Voice Tunnel] Stopping tunnel...");
    t.stop();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[Civic Voice Tunnel] Failed:", err);
  process.exit(1);
});
