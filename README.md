# SiteCenter Desktop

System tray app for SiteCenter: open monitored sites in the browser and SSH to servers from the tray.

Installers are on [GitHub Releases](https://github.com/sitecenter-org/desktop/releases). Each release’s **Source code (zip)** / **tar.gz** is a snapshot of this application (not the rest of the SiteCenter platform).

## Build from source

Prerequisites: Node.js 22+, Rust 1.94+, and platform WebView libraries (Linux: WebKitGTK 4.1, GTK 3, Ayatana appindicator; macOS: Xcode Command Line Tools; Windows: VS Build Tools with C++).

```bash
npm ci
npm run tauri build
```

Installers land under `src-tauri/target/release/bundle/` (`.deb` / `.rpm` / AppImage on Linux; `.dmg` on macOS; NSIS/MSI on Windows).

Development: `npm run tauri dev`.

Sign-in uses the same Keycloak realm as the web app (public client `sitecenter-desktop`, PKCE) or an API token from SiteCenter **Integrations**. Defaults are in `.env.example`.

The private `deploy/` release pipeline is not included in published snapshots.
