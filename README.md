# SiteCenter Desktop

A small cross-platform tray app for [sitecenter.app](https://sitecenter.app). It shows the live status of every site and server you monitor, opens their monitoring pages in your browser, and starts SSH sessions in your own terminal — without ever handling your SSH keys or passwords.

Built with Tauri 2 and SvelteKit, so it uses your OS native webview instead of bundling a browser. It runs hidden in the tray until you need it, and it is a read-only client of the SiteCenter API: it never changes your monitoring configuration.

Download installers from [GitHub Releases](https://github.com/sitecenter-org/desktop/releases).

## What it does

- **Status at a glance.** A searchable tree of your workspaces, with a colored dot per site and server, plus an aggregated dot for each `Sites` / `Servers` group and for the workspace itself. Green when everything monitored is OK, orange when most of it is, red otherwise, gray when nothing is monitored.
- **Open the monitoring page in one click.** Every site, server, and workspace row links straight to its page in the SiteCenter web console.
- **One-click SSH.** Opens a session to the host recorded in SiteCenter in your normal terminal. When a host has several logins configured, a small picker lets you choose one.
- **Desktop notifications.** New unread SiteCenter notifications (checked every 30 seconds) become OS notifications; an in-app bell keeps the list with mark-as-read.
- **Auto-refresh you control.** Pick 5s, 15s, 30s, 1m, or 5m (default 1m), or refresh manually.
- **Stays out of the way.** Starts in the tray, closing the window hides it instead of quitting, and a tray click toggles it back. Tray menu: Show, Hide, Quit. There is also an always-on-top toggle.
- **Multi-account and multi-workspace.** Switch between SiteCenter accounts, and see every workspace in one tree. Window size, tree expansion, scroll position, and search text are remembered per account.

## Why SiteCenter

[sitecenter.app](https://sitecenter.app) is the monitoring platform this app talks to. It covers rather more than plain uptime pings:

- **Sites** — uptime, page content and keyword checks, SSL certificate expiry, multi-page availability, security scans, backlink tracking.
- **Domains** — DNS/status checks, WHOIS expiry reminders, domain security checks.
- **Servers and hosts** — ping, TCP port, DNS blocklist, cron/heartbeat, network path traces, plus pushed CPU, memory, and disk metrics and health probes for MySQL, MariaDB, PostgreSQL, MongoDB, Redis, and SMTP through the free [Linux agent scripts](https://github.com/sitecenter-org/linux) and one-command server auto-registration.
- **Applications** — pushed per-instance application statistics.
- **Alerting** — email, Telegram, webhooks, SMS, in-app notifications, or an automatically created task.
- **Beyond alerts** — custom dashboards, public status pages, scheduled reports, incident and task tracking, and multi-workspace setups for agencies managing many clients.

There is a free tier; check frequency and history retention depend on the plan. Product documentation lives at [docs.sitecenter.app](https://docs.sitecenter.app), and there is a page about this app at [sitecenter.app/pub/products/sitecenter-desktop](https://sitecenter.app/pub/products/sitecenter-desktop/).

## Powered by sitecenter.org

The checks themselves do not run on your machine or in this app. The monitoring network that probes your sites and hosts, and the backend API that serves the results, are operated as [sitecenter.org](https://sitecenter.org) infrastructure. This app only reads those results over HTTPS.

## SSH without weakening your security

One-click SSH is convenient precisely because the app does as little as possible:

- **No secrets in the app.** It stores no SSH passwords and no private keys, and never asks for them.
- **Your own SSH client, your own terminal.** It shells out to the system `ssh` binary in your terminal — `konsole`, `kgx`, or `x-terminal-emulator` on Linux, Terminal.app on macOS, `cmd /k ssh` on Windows (or PuTTY if you prefer). Your `~/.ssh/config`, keys, `ssh-agent` or Pageant, hardware tokens, and MFA all keep working exactly as they do when you type the command yourself.
- **A plain command, nothing injected.** The command built is just `ssh [-p PORT] user@host`. No extra options, no key material on the command line.
- **A direct connection.** Sessions go straight from your machine to your server. SiteCenter is not a proxy, bastion, or tunnel, and sees none of the session traffic.
- **Only non-secret metadata is stored server-side.** SiteCenter keeps the hostname, port, and login names, which is what makes the shortcut possible.
- **Sign-in that works with your password manager.** OAuth2 Authorization Code with PKCE opens in your **system browser**, so saved passwords and 2FA apply; the redirect lands on an ephemeral `127.0.0.1` listener and the `state` value is validated before the code is accepted. Tokens are kept locally via `tauri-plugin-store`.
- **A narrow permission surface.** The app requests only what it uses — window always-on-top, notifications, opening URLs, local store, and window state ([`src-tauri/capabilities/default.json`](src-tauri/capabilities/default.json)).

## Install

Grab the asset for your platform from [GitHub Releases](https://github.com/sitecenter-org/desktop/releases):

- **Linux** — `.deb`, `.rpm`, or AppImage (x86_64)
- **macOS** — `.dmg` for Apple Silicon and Intel (macOS 10.15+)
- **Windows** — NSIS installer (`.exe`), installs for the current user

Each release's **Source code (zip / tar.gz)** is a snapshot of this application only, not of the rest of the SiteCenter platform.

## Sign in and configure

On first launch, choose **Sign in with SiteCenter** to authenticate through Keycloak in your browser. If your login is attached to several SiteCenter accounts, pick one from the list. Users need the realm role `my-sitecenter-user`, the same one the web app requires.

Alternatively, use **Use API token instead** and enter an API base URL, account code, and a token from SiteCenter **Integrations**. The connection is tested before the settings are saved.

The settings screen also holds the API base URL and account code, and on Windows lets you choose between the OpenSSH client and PuTTY with Pageant. Keycloak endpoints default to production and can be overridden at build time via [`.env.example`](.env.example).

## Build from source

Prerequisites: Node.js 22+, Rust 1.94+, and the platform WebView libraries — Linux: WebKitGTK 4.1, GTK 3, Ayatana AppIndicator, librsvg, patchelf, libsoup 3; macOS: Xcode Command Line Tools; Windows: Visual Studio Build Tools with the C++ workload.

```bash
npm ci
npm run tauri build
```

Installers land under `src-tauri/target/release/bundle/`. For development, use `npm run tauri dev`; `npm run check` runs the TypeScript check.

The private `deploy/` release pipeline is not included in published snapshots.

## Links

- Platform: [sitecenter.app](https://sitecenter.app) · [pricing](https://sitecenter.app/pub/tariff/) · [docs](https://docs.sitecenter.app)
- Monitoring infrastructure: [sitecenter.org](https://sitecenter.org)
- Server agent scripts: [github.com/sitecenter-org/linux](https://github.com/sitecenter-org/linux)
- Releases: [github.com/sitecenter-org/desktop/releases](https://github.com/sitecenter-org/desktop/releases)
- Security reports: [SECURITY.md](SECURITY.md) (email sitecenter.org@gmail.com; do not file public issues)

## License

See [LICENSE](LICENSE).
