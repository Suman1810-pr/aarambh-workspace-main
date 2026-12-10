/* eslint-disable @typescript-eslint/no-require-imports */
// PM2 process file for CloudPanel. Run as the site user from the app folder.
const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");

const appDir = __dirname;
const env = parseEnv(fs.readFileSync(path.join(appDir, ".env"), "utf8"));
const host = env.HOST || "127.0.0.1";
const port = env.PORT || "3000";

module.exports = {
  apps: [
    {
      name: "agpm-web",
      cwd: appDir,
      script: "node_modules/next/dist/bin/next",
      args: `start --hostname ${host} --port ${port}`,
      exec_mode: "fork",
      instances: 1,
      env: { NODE_ENV: "production" },
      max_memory_restart: "600M",
      kill_timeout: 10000,
      listen_timeout: 15000,
      time: true,
    },
    {
      name: "agpm-worker",
      cwd: appDir,
      script: "dist/worker/index.mjs",
      node_args: "--env-file=.env",
      exec_mode: "fork",
      instances: 1,
      env: { NODE_ENV: "production" },
      max_memory_restart: "300M",
      kill_timeout: 30000,
      restart_delay: 5000,
      time: true,
    },
  ],
};
