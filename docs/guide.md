# Athlete and coach guide

[Home](../README.md) · [PM5 pairing](ios.md) · [Data handling](architecture.md)

## Train without an account

Open **Workouts** and choose a sample. Each card lists the activity, total target and blocks. A total of **2500 m + 4:00 timed** means five 500 m efforts with four minutes of scheduled rest. The app cannot predict how long the distance efforts will take.

To build your own session, choose **Create workout** or **Edit a copy**. Enter a name, select Row, Ski, Bike or Run, and set the following fields for each block.

| Field | Meaning |
|---|---|
| Phase | Warm-up, Work or Cool-down. This name appears on the timer. |
| Rounds | Number of repeats, from 1 to 100 |
| Target and unit | Whole seconds (s) or meters (m) per round |
| Rest | Seconds between rounds in this block, from 0 to 3600 |

For a mixed session, set a one-round 300 s warm-up. Add a Work block with five 500 m rounds and 60 s rest. Add a one-round 180 s cool-down. The preview should read **2500 m + 12:00 timed**. Move blocks up or down or remove them. At least one block must remain. Save creates a new library entry and leaves the original intact.

## During a session

- Start the session when ready. Timed phases advance automatically. Tap **Complete distance** when the PM5 or another device shows the target. The last round leads straight into the next block or summary.
- **Pause** freezes elapsed time. **Resume** continues the same phase. Enable **Audio cues** for phase changes. Use the visible timer if your device is muted or locked. Keep the app in the foreground for Bluetooth and sound.
- A reload restores the session on the same device. Running time continues while the page is closed. A paused session stays paused. Reconnect the PM5 and re-enable audio after reload.
- **Finish** ends the session early. Check the total meters before saving. The default counts completed distance targets only. Enter the monitor total for timed efforts or partial distances. The timer includes rests and excludes paused time. **Discard** drops the session.
- For a live display without a training plan, use **PM5**. That screen does not save a workout. See [machine instructions](ios.md).

## Review your week

Open **Logbook**. Filter by activity or inclusive dates. Totals group matching sessions by Monday in your local time zone. Durations are minutes and seconds, so 75:00 means 75 minutes. **Export CSV** exports the filtered sessions with date, activity, workout, seconds and meters. On iPhone, choose a destination in the share sheet. CSV is a report and cannot restore an account.

## Sync across devices

## Create an account and sync

1. Open **Sign in → Create account**. Use an email address and a password with at least eight characters. Firebase Authentication creates the account; no custom key is exposed to the athlete.
2. Sign in on another browser or iPhone build with the same email and password. Firestore records are scoped to the authenticated account ID.
3. New workouts and session results sync when saved. **Sync this device** imports guest records and retries uploads. Keep the original browser data until you see the records in the signed-in account.
4. Choose **Forgot password?** to get a reset email. Choose **Sign out** to end the session on this device. In the account screen, **Delete account and cloud data** permanently removes the Firebase account, profile and synced records; guest-only copies on other devices remain on those devices.
5. To inspect accounts, project owners open Firebase Console → **Authentication → Users**. To inspect workouts, open **Firestore → users → [account ID] → records**. Security rules allow each athlete to access only their own documents; the console owner can inspect all data.

## Work with a coach

The coach chooses **Create invitation** and sends the single-use code privately to one athlete. It expires in 24 hours. The athlete enters it under **Invitation from your coach**. Both parties use **Sync now** to refresh. Match the connection identifier before sharing.

Coach invitations and shared results are not included in the Firebase account experience yet. The legacy Node API has a prototype workflow, but it is not connected to the hosted Firebase signup flow.
