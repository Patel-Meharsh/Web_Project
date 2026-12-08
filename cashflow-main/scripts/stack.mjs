#!/usr/bin/env node
/**
 * Local stack launcher for Cashflow. Works on macOS, Linux and Windows (Node 24, pnpm, Docker).
 *
 *   pnpm stack setup          first run: install, start Supabase, write the .env files
 *   pnpm stack up [--mobile]  start Supabase + api, worker, web in the background (idempotent)
 *   pnpm stack down [--all]   stop the dev servers; --all also stops Supabase
 *   pnpm stack status         services + port check
 *   pnpm stack logs <name> [-f]   last 200 lines of api|worker|web|mobile (-f to follow)
 *   pnpm stack restart <name>
 *   pnpm stack reset-db       reapply supabase/migrations + seed (wipes local data)
 *   pnpm stack db-types       regenerate apps/api Kysely types from the live schema
 *
 * Servers run detached; logs go to .dev/logs/<name>.log and pids to .dev/pids/<name>.pid.
 */
import { execSync, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  watchFile,
  writeFileSync,
} from "node:fs";
import { connect } from "node:net";
import { networkInterfaces } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEV = join(ROOT, ".dev");
const LOGS = join(DEV, "logs");
const PIDS = join(DEV, "pids");
const IS_WINDOWS = process.platform === "win32";

const WEB_PORT = 5173;
const SERVICES = {
  api: { cmd: "pnpm --filter @cashflow/api dev", port: 8787 },
  worker: { cmd: "pnpm --filter @cashflow/api dev:worker" },
  web: { cmd: "pnpm --filter @cashflow/web dev", port: WEB_PORT },
  mobile: { cmd: "pnpm --filter @cashflow/mobile dev", port: 8081, optional: true },
};
const INFRA_PORTS = { "supabase-api": 54321, postgres: 54322, studio: 54323, mailpit: 54324 };

const color = (code) => (s) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s);
const [green, yellow, red, cyan, dim] = [32, 33, 31, 36, 2].map(color);
const ok = (s) => console.log(green(`✓ ${s}`));
const info = (s) => console.log(cyan(`▸ ${s}`));
const warn = (s) => console.log(yellow(`! ${s}`));
const die = (s) => {
  console.error(red(`✗ ${s}`));
  process.exit(1);
};

const run = (cmd, opts = {}) => execSync(cmd, { cwd: ROOT, stdio: "inherit", ...opts });
const capture = (cmd) =>
  execSync(cmd, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const has = (cmd) =>
  spawnSync(IS_WINDOWS ? "where" : "which", [cmd], { stdio: "ignore", shell: IS_WINDOWS })
    .status === 0;

function portUp(port) {
  return new Promise((done) => {
    const socket = connect({ port, host: "localhost", autoSelectFamily: true });
    socket.once("connect", () => (socket.destroy(), done(true)));
    socket.once("error", () => done(false));
    socket.setTimeout(500, () => (socket.destroy(), done(false)));
  });
}

function preflight() {
  if (!has("pnpm")) die("pnpm not found. Install Node 24 (see .nvmrc) and run: corepack enable");
  if (!has("docker")) die("docker not found. Install Docker Desktop.");
  if (spawnSync("docker", ["info"], { stdio: "ignore", shell: IS_WINDOWS }).status !== 0) {
    die("Docker is not running. Start Docker Desktop.");
  }
  if (!existsSync(join(ROOT, "node_modules"))) die("Dependencies missing. Run: pnpm stack setup");
}

function supabaseEnv() {
  const out = capture("pnpm exec supabase status -o env");
  return Object.fromEntries(
    out
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  );
}

async function ensureSupabase() {
  if ((await portUp(54321)) && (await portUp(54322))) return ok("Supabase already running");
  info("Starting Supabase (first start pulls images and applies migrations)…");
  run("pnpm exec supabase start", { stdio: ["ignore", "ignore", "inherit"] });
  ok("Supabase up");
}

/** Replace KEY=… in an env file, or append it. */
function setEnv(file, key, value) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (i >= 0) lines[i] = `${key}=${value}`;
  else lines.splice(lines.at(-1) === "" ? lines.length - 1 : lines.length, 0, `${key}=${value}`);
  writeFileSync(file, lines.join("\n"));
}

function lanIp() {
  const nets = Object.values(networkInterfaces()).flat();
  return nets.find((n) => n && n.family === "IPv4" && !n.internal)?.address ?? "localhost";
}

function storageServiceKey() {
  const [container] = JSON.parse(capture("docker inspect supabase_storage_cashflow"));
  const entry = container.Config.Env.find((e) => e.startsWith("SERVICE_KEY="));
  return entry?.slice("SERVICE_KEY=".length) ?? "";
}

async function setup() {
  info("Installing dependencies…");
  run("pnpm install");
  preflight();
  await ensureSupabase();

  const apiEnv = join(ROOT, "apps/api/.env");
  if (existsSync(apiEnv)) warn("apps/api/.env exists — leaving it alone");
  else {
    const sb = supabaseEnv();
    copyFileSync(join(ROOT, "apps/api/.env.example"), apiEnv);
    setEnv(apiEnv, "DATABASE_URL", sb.DB_URL);
    setEnv(apiEnv, "SUPABASE_URL", sb.API_URL);
    setEnv(apiEnv, "SUPABASE_SERVICE_ROLE_KEY", storageServiceKey());
    setEnv(apiEnv, "BETTER_AUTH_SECRET", randomBytes(32).toString("hex"));
    setEnv(apiEnv, "SMS_OUTBOX_FILE", join(DEV, "sms-outbox.jsonl").replaceAll("\\", "/"));
    ok("wrote apps/api/.env (local Supabase values, fresh auth secret)");
  }

  const webEnv = join(ROOT, "apps/web/.env");
  if (existsSync(webEnv)) warn("apps/web/.env exists — leaving it alone");
  else {
    writeFileSync(webEnv, "VITE_API_MOCK=0\n");
    ok("wrote apps/web/.env (real API; `pnpm --filter @cashflow/web dev:mock` for seeded data)");
  }

  const mobileEnv = join(ROOT, "apps/mobile/.env");
  if (existsSync(mobileEnv)) warn("apps/mobile/.env exists — leaving it alone");
  else {
    copyFileSync(join(ROOT, "apps/mobile/.env.example"), mobileEnv);
    setEnv(mobileEnv, "WEB_URL", `http://${lanIp()}:${WEB_PORT}`);
    ok("wrote apps/mobile/.env (WEB_URL points at this machine's LAN IP)");
  }
  console.log();
  ok("Setup done. Next: pnpm stack up");
}

const pidFile = (name) => join(PIDS, `${name}.pid`);
const logFile = (name) => join(LOGS, `${name}.log`);

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function runningPid(name) {
  if (!existsSync(pidFile(name))) return null;
  const pid = Number(readFileSync(pidFile(name), "utf8"));
  return alive(pid) ? pid : null;
}

function start(name) {
  if (runningPid(name)) return warn(`${name} already running — leaving it alone`);
  mkdirSync(LOGS, { recursive: true });
  mkdirSync(PIDS, { recursive: true });
  const out = openSync(logFile(name), "w");
  const child = spawn(SERVICES[name].cmd, {
    cwd: ROOT,
    shell: true,
    detached: true,
    windowsHide: true,
    stdio: ["ignore", out, out],
  });
  closeSync(out);
  writeFileSync(pidFile(name), String(child.pid));
  child.unref();
  ok(`${name} started (logs: .dev/logs/${name}.log)`);
}

function stop(name) {
  const pid = runningPid(name);
  rmSync(pidFile(name), { force: true });
  if (!pid) return false;
  if (IS_WINDOWS) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      process.kill(pid, "SIGTERM");
    }
  }
  return true;
}

async function portReport() {
  console.log(`  Ports (${dim("· = not listening / still starting")}):`);
  const entries = [
    ...Object.entries(INFRA_PORTS),
    ...Object.entries(SERVICES)
      .filter(([, s]) => s.port)
      .map(([n, s]) => [n, s.port]),
  ];
  for (const [name, port] of entries) {
    console.log(`    ${(await portUp(port)) ? green("●") : dim("·")} ${name.padEnd(14)} :${port}`);
  }
}

async function up(flag) {
  preflight();
  if (!existsSync(join(ROOT, "apps/api/.env"))) die("apps/api/.env missing. Run: pnpm stack setup");
  await ensureSupabase();
  for (const [name, service] of Object.entries(SERVICES)) {
    if (!service.optional || flag === "--mobile") start(name);
  }
  console.log();
  console.log(`  Web     http://localhost:${WEB_PORT}   (proxies /api to :8787)`);
  console.log("  API     http://localhost:8787/api/health");
  console.log("  Studio  http://127.0.0.1:54323");
  console.log("  OTP codes: pnpm stack logs api   (or .dev/sms-outbox.jsonl)");
  console.log();
  await new Promise((r) => setTimeout(r, 3000));
  await portReport();
}

async function status() {
  for (const name of Object.keys(SERVICES)) {
    const pid = runningPid(name);
    console.log(
      `    ${pid ? green("●") : dim("·")} ${name.padEnd(8)} ${pid ? `pid ${pid}` : "stopped"}`,
    );
  }
  console.log();
  await portReport();
}

function tail(text, lines) {
  return text.split(/\r?\n/).slice(-lines).join("\n");
}

function logs(name, follow) {
  if (!SERVICES[name]) die(`unknown service '${name}' (${Object.keys(SERVICES).join("|")})`);
  const file = logFile(name);
  if (!existsSync(file)) die(`no log for ${name} yet — is it running? (pnpm stack status)`);
  console.log(tail(readFileSync(file, "utf8"), 200));
  if (!follow) return;
  let size = statSync(file).size;
  watchFile(file, { interval: 500 }, (curr) => {
    if (curr.size < size) size = 0;
    process.stdout.write(readFileSync(file).subarray(size).toString("utf8"));
    size = curr.size;
  });
}

const [command = "up", arg, flag] = process.argv.slice(2);

switch (command) {
  case "setup":
    await setup();
    break;
  case "up":
    await up(arg);
    break;
  case "down":
    for (const name of Object.keys(SERVICES)) if (stop(name)) ok(`${name} stopped`);
    if (arg === "--all") {
      run("pnpm exec supabase stop");
      ok("Supabase stopped");
    }
    break;
  case "status":
    await status();
    break;
  case "logs":
    logs(arg, flag === "-f" || flag === "--follow");
    break;
  case "restart":
    if (!SERVICES[arg]) die(`unknown service '${arg}' (${Object.keys(SERVICES).join("|")})`);
    stop(arg);
    await new Promise((r) => setTimeout(r, 1000));
    start(arg);
    break;
  case "reset-db":
    preflight();
    await ensureSupabase();
    run("pnpm exec supabase db reset");
    ok("migrations + seed reapplied");
    break;
  case "db-types":
    preflight();
    await ensureSupabase();
    run("pnpm --filter @cashflow/api db:types", {
      env: { ...process.env, DATABASE_URL: supabaseEnv().DB_URL },
    });
    ok("apps/api/src/db/types.ts regenerated");
    break;
  default:
    console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0]);
    if (!["help", "-h", "--help"].includes(command)) process.exitCode = 1;
}
