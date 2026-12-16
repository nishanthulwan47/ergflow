# Verification checklist

[Home](../README.md) · [iPhone setup](ios.md)

## Repeatable checks

Run from the repository root with Node 24 and Python 3. Use a disposable test server. The browser suite creates temporary accounts.

```sh
npm ci
npm test
npm run ios
python3 -m venv .venv
. .venv/bin/activate
pip install playwright
python -m playwright install chromium
DB_PATH=:memory: PORT=8091 node server.mjs &
server_pid=$!
python smoke.py
kill "$server_pid"
```

The Node suite checks packet units, truncated data, isolation, retries, conflicts, invitations, assignment, revocation and deletion. Browser tests run at 390 and 1280 pixels. They exercise demo mode, editor changes, a shortened five-round session, paused reload, CSV, second-device sync and deletion. A mocked bridge delivers deterministic packets for each machine, disconnects and reconnects. These tests cannot confirm radio behavior.

## Manual session

- Use keyboard navigation from the homepage through the editor. Turn on VoiceOver and check phase changes are announced without every timer tick.
- Run the mixed example from the [guide](guide.md). Verify the ordering, four rests and no final rest. Pause and reload, then finish early and verify the summary.
- Save two results, filter by activity and dates, compare Monday totals to the CSV and check the homepage period selector. Confirm guest and account records stay separate.
- Test two clients after an offline save, then sync. Test coach invitation, assignment and one selected result. Revoke and verify a stale client cannot share again.

## Hardware sign-off

| Machine | Pair and permission | Compare distance, power, pace and rate | Drop and reconnect | Recorded workout |
|---|---|---|---|---|
| RowErg PM5 | Pending | Pending | Pending | Pending |
| SkiErg PM5 | Pending | Pending | Pending | Pending |
| BikeErg PM5 | Pending | Pending | Pending | Pending |

For each row record app commit, iPhone model, iOS version and firmware in issue #2. Start with permission denied, verify manual fallback, then grant access and match the displayed PM5 number. Exercise for two minutes and compare four readings at steady effort and after a pace change. Check rpm and 1000 m splits on BikeErg. Interrupt Bluetooth, reconnect, change machines and check for stale readings. Complete one distance interval and verify the saved result. Never upload private keys or athlete data with test reports.

The GitHub Release checks workflow runs the web suite and builds an unsigned simulator artifact on macOS. A successful simulator build is not proof of physical pairing or signing. Document the passing run and device results before releasing.
