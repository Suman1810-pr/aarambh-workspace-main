# Environment report

Inspected on 2026-12-01 (Phase 8 hardening). This machine is the **local MySQL production stand-in**. The CloudPanel VPS has **not** been inspected.

## 1. Development / stand-in host

| Item | Found | How |
| --- | --- | --- |
| OS | Ubuntu 24.04, kernel 7.0.0-42-generic, x86_64, host `vatsal-pc` | `uname -a` |
| CPU / RAM | 16 cores, 14 GB RAM | `nproc`, `free -h` |
| Node.js | 24.22.0 at `/usr/bin/node` | `node -v` |
| npm | 11.19.1 | `npm -v` |
| MySQL | 8.0.46, service **active**, database `agpm` on `127.0.0.1:3306` | `mysql --version`, `systemctl is-active mysql` |
| App root | `/home/starter/Desktop/Codewala/agpm` | `pwd` |
| App bind | `HOST=127.0.0.1`, `PORT=3000`, `APP_URL=http://127.0.0.1:3000` | `.env` (non-secret keys) |

Prefer matching `APP_URL` to the host you open in the browser. Locally, Origin checks treat **`localhost` and `127.0.0.1` as equivalent** so either URL works with server actions.
| `DATABASE_PROVIDER` | `mysql` | `.env` |
| Uploads | `./.data/uploads` (relative; local stand-in) | `.env` |
| Backups | `./.data/backups`, retention 14 days | `.env` |
| PM2 | Not installed on this host | `command -v pm2` |
| Nginx / CloudPanel | Not installed on this host | `command -v` |

Package manager: **npm**.

## 2. Library versions

Pinned in `package.json` (Next 16.4.6, Prisma 7.10.1, React 19.3.1, Vitest 5.1.2, Playwright 1.65.1, `@axe-core/playwright` 4.14.1). Production requires Node **22.12+** (this host satisfies with 24.22.0).

## 3. Production server (CloudPanel) — not inspected

Nothing below is known until SSH as the site user. Fill after first connect:

| Fact | Command |
| --- | --- |
| OS / arch | `uname -a && cat /etc/os-release` |
| RAM / swap | `free -h` |
| Disk | `df -h` |
| Node / npm | `node -v; npm -v; command -v node` |
| MySQL / MariaDB | `mysql -e "SELECT VERSION();"` |
| PM2 | `command -v pm2; pm2 -v` |
| Site user / home | `whoami; echo $HOME` |
| Site root | CloudPanel UI + `ls ~/htdocs` |
| App port | CloudPanel Node.js site settings (example target `9595`) |
| Absolute data paths | Confirm `UPLOAD_DIR` / `BACKUP_DIR` under site data home |

Until then, Phase 8 verifies against the **local MySQL stand-in** only. Do not claim public go-live.
