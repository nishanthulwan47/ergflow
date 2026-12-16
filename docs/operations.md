# Web deployment and recovery

[Home](../README.md) · [Privacy and API](architecture.md)

## Firebase Hosting guest edition

Firebase Hosting can serve the app at a free `PROJECT_ID.web.app` address with HTTPS. This edition supports local workouts, the logbook and the simulated PM5 demo. It does not include account sync or coach sharing because Firebase Hosting is static and the current account API runs in the Node server. It also cannot pair an iPhone browser with a PM5. Build the native iOS app for Bluetooth.

Create a Firebase project in the Firebase Console and enable Hosting. From the repository root, sign in with Firebase CLI and deploy the generated static folder.

```sh
npm ci
npx firebase-tools login
npm run build:firebase
npx firebase-tools deploy --only hosting --project YOUR_FIREBASE_PROJECT_ID
```

Firebase prints the HTTPS `web.app` address after deployment. Keep the generated folder out of commits. To use a custom domain, open Hosting in the Firebase Console, select **Add custom domain**, and follow its DNS instructions at the registrar. Wait until Firebase verifies the DNS records and provisions HTTPS before sharing the address. Do not replace those records with guessed values.

The Firebase project ID and Google sign-in are needed to publish. The current workspace has no Google Cloud login, so this repository is prepared for deployment, but no Firebase project or public site has been created.

## Local configuration

Node 24 serves the UI and API on `127.0.0.1:8080` by default. Override `HOST`, `PORT` and `DB_PATH` as needed. Choose a private writable database directory. Use `:memory:` only for tests. Keep one server instance per SQLite database. The frontend needs no external CDN.

## HTTPS deployment

Choose a host with Docker Compose, persistent storage and a domain you control. Configure DNS and open inbound TCP 80 and 443. Replace the sample domain with your hostname. Set the variable in each operations shell.

```sh
export DOMAIN=training.example.org
docker compose config
docker compose up -d --build
docker compose ps
curl -fsS "https://$DOMAIN/" | grep Ergflow
```

Caddy obtains the certificate, redirects HTTP and proxies to the internal app. The data volume holds SQLite. The certs volume holds Caddy state. Check both services and the certificate. Visit `/#train`, `/#demo` and `/#account` directly. Run the manual checklist against a staging database before allowing real signups.

Before public access, enforce rate limits and request quotas at the edge, review key storage and privacy, configure disk and error alerts, schedule encrypted backups and test a restore. Hide sensitive request headers and bodies from logs. The preview is temporary and intended for owner testing. No production domain is configured.

## Backup and rollback

Record the deployed commit. Stop the app briefly before copying SQLite so no transaction is in progress. Restrict the backup file and move it into encrypted storage.

```sh
umask 077
docker compose stop app
docker compose cp app:/data/ergflow.sqlite ./ergflow.sqlite.backup
docker compose start app
```

Check the backup with `sqlite3 ergflow.sqlite.backup 'PRAGMA integrity_check;'`. Restore a copy on an isolated test host first. Stop the app, preserve the current database separately and copy the verified database into the data volume with ownership for the Node user. Rebuild the last known good commit with the same volume and domain. Check guest navigation, registration, sync and account isolation. Never use `docker compose down -v` for routine restarts because it removes persistent data.
