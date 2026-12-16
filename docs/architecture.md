# Architecture and data handling

[Home](../README.md) · [Operations](operations.md)

## Components

| File | Responsibility |
|---|---|
| `index.html`, `style.css`, `lake.svg` | Responsive shell, navigation, layout and original illustration |
| `app.js` | Hash routing, editor, timing, logbook, accounts, sharing and simulated monitor |
| `pm.js` | Concept2 BLE notification decoding and web pairing |
| `native.js` | Capacitor adapter for Bluetooth, HTTP, file shares and haptics |
| `prepare-ios.mjs` | Bundle the same app for native iOS and copy static assets |
| `server.mjs` | Static allowlist, security headers, account API and SQLite persistence |
| `platform.test.mjs`, `smoke.py` | API and packet tests, browser scenarios and simulated pairing |

The web application serves plain ES modules. Hash routes `#train`, `#build`, `#log`, `#account`, `#monitor` and `#demo` remain on the same HTML document. The iOS bundle registers the native bridge before importing the app. A server URL is optional for iOS.

## Training engine

A plan holds an ID, name, sport and ordered blocks. Each block contains a phase, target, unit, repeat count and inter-round rest. For each block the timed component is rest × (rounds − 1) plus timed effort seconds. Distance work waits for manual completion. The timer uses elapsed wall time instead of counting callbacks. Device clock changes can affect results.

Each transition saves the block index, round, rest flag, phase start, completed time and target meters locally. Pausing saves the pause instant. Resume shifts the start time by the paused duration. A completed session becomes a log entry only after saving. Reload does not resume Bluetooth pairing. Active sessions are never transferred to another device.

## Monitor

Native iOS uses Capacitor Community Bluetooth LE. Web pairing requires Web Bluetooth and a secure context in a supported browser such as Chrome on a compatible desktop. The device picker filters names beginning with PM5. The client subscribes to Concept2 service `ce060030-43e5-11e4-916c-0800200c9a66`. Characteristics replace 0030 with 0031 (distance), 0032 (rate, speed and pace) and 0036 (stroke power). The decoder reads little-endian fields and ignores short packets. Bike pace uses speed. Confirm the units and characteristic availability against actual firmware before relying on readings.

The monitor sends no control commands. Raw readings stay in memory and do not populate the log automatically. The demo generates changing numbers locally without requesting Bluetooth. Disconnect before choosing another monitor.

## API and privacy

All API calls are JSON POSTs under `/api/`. Except for registration, the Authorization header holds the raw random account key. Do not log headers. The server stores the SHA-256 digest of this 256-bit key and a separate account ID. The browser stores the key and account records in local storage. Avoid shared devices. The current implementation has no password recovery or key rotation.

| Action | Request and effect |
|---|---|
| `register` | Empty object. Returns a new secret once. |
| `sync` | Send `records`, an array of plans and results. Empty array fetches the current account snapshot. |
| `invite` | Creates a one-use random code with 24-hour validity. |
| `accept` | Redeem `code` from another account. |
| `send` | Send `link` and `record`. A coach must include `day` in YYYY-MM-DD format for a plan. Athletes can send results only. |
| `revoke` | Remove the specified `link` and associated messages as either participant. |
| `delete` | Delete the current account and cascade to records, links and messages. |

Client-generated IDs make identical retries idempotent. Updates create copies. Sync merges distinct IDs. A reused ID with different serialized content causes HTTP 409 and rolls back the request. Export local results before investigating conflicts. A 401 indicates a rejected key, 403 a disallowed action, 413 an oversized payload. Records are limited to 8191 serialized characters and request bodies to two million characters. Large histories need pagination before scaling.

SQLite stores plaintext training content. Transport security belongs at the HTTPS proxy. The account cache and guest data are separate. Deletion does not erase device caches elsewhere, previously shared exports or historical backups. The operator must define retention and privacy policies before public launch.
