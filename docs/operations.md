# Web deployment and recovery

[Home](../README.md) · [Privacy and API](architecture.md)

## Firebase Hosting with accounts

Firebase Hosting serves the web app from a `PROJECT_ID.web.app` address with HTTPS. Firebase Authentication provides email/password sign-up, sign-in and password reset. Cloud Firestore stores each user's profile and training records, while `firestore.rules` restricts reads and writes to the signed-in owner. The project's Authentication → Users screen is the user list for the project owner. The website does not provide a public user listing or admin page. Use the native iOS build for iPhone PM5 pairing.

Create a Firebase project, enable Email/Password under Authentication → Sign-in method, create a production-mode Firestore database, and register a web app. Add the Firebase web configuration to `firebase-client.js`. Select a Firestore location carefully; it cannot be changed after database creation. From the repository root, sign in with Firebase CLI and deploy Hosting and Firestore rules.

```sh
npm ci
npx firebase-tools login
npm run build:firebase
npx firebase-tools deploy --only hosting,firestore:rules --project YOUR_FIREBASE_PROJECT_ID
```

Firebase prints the HTTPS `web.app` address after deployment. Keep the generated folder out of commits. To view accounts, use Firebase Console → Authentication → Users. To view training data, open Firestore → users. For local sign-up testing, add `localhost` to Authentication → Settings → Authorized domains if it is not already present. The project uses the Spark no-cost plan; stay within its quotas and review usage before expanding traffic.

The Firebase web API key is public project configuration, not an administrative credential. Never add Firebase Admin SDK credentials or service-account keys to this repository or browser bundle.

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
