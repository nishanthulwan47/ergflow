# iPhone installation, Bluetooth and distribution

[Home](../README.md) · [Testing](testing.md)

## Getting a build

The source contains a Capacitor 8 iOS application. An unsigned simulator archive runs only in a Mac simulator. An iPhone requires an Apple-signed build. There is currently no public install link. Safari on iPhone cannot substitute for the native Bluetooth bridge.

For a development installation use a Mac with Xcode 26 or a compatible newer version, Node.js 24 and a connected iPhone. The generated target requires iOS 15 or later. From the repository root run

```sh
npm ci
npm run ios
open ios/App/App.xcodeproj
```

Select **App → Signing & Capabilities**, choose your Apple team and enable automatic signing. The proposed identifier is `com.nishanthulwan.ergflow`. Confirm ownership before distribution. If it changes, update both the target and `capacitor.config.json`. Select the connected phone as the run destination, trust the Mac and enable Developer Mode if requested. Run with ⌘R.

The iOS build uses Firebase Authentication and Firestore for the same sign-in and training sync as the web app. PM5 pairing requires the native Bluetooth plugin and testing on a real iPhone with each machine. The Firebase web configuration is public app configuration; never ship Firebase Admin SDK service-account credentials in the bundle. Build with `npm run ios`, then open `ios/App/App.xcodeproj` in Xcode and select a signing team.

## Pair one monitor

1. Enable Bluetooth on the iPhone. Wake the monitor and open its **Connect** screen. Close other training apps using the PM5. Identify the number displayed on the monitor.
2. Open **PM5** in Ergflow. Choose **RowErg**, **SkiErg** or **BikeErg**. Tap **Connect PM5**. Allow Bluetooth and select the matching PM5 in the app picker.
3. Start moving. Check distance, split, rate and power against the physical display. Changing machines disconnects the previous monitor. Use **Disconnect** when done.
4. For a recorded interval session instead, start the matching workout in **Workouts** and tap **Connect PM5** in the timer. Pause while pairing if needed. The workout activity selects the units. Finish distances manually and confirm total meters at the end.

| Machine | Pace | Rate |
|---|---|---|
| RowErg | time per 500 m | strokes/min |
| SkiErg | time per 500 m | strokes/min |
| BikeErg | time per 1000 m calculated from speed | rpm |

The selected type determines units. There is no automatic machine identification. If disconnected, ignore old readings, wake the monitor and tap **Connect PM5** again. If the picker is empty, check Bluetooth permission under iPhone Settings, move closer, confirm the PM5 is advertising and check firmware. When permission is denied, manual training remains available. Background capture and automatic monitor programming are unsupported.

## TestFlight and App Store

Use an Apple Developer Program team with distribution rights. Create the matching App Store Connect record. Confirm the identifier, signing, current SDK requirement, unique build number, app icon, supported devices and entitlement settings. Verify the [device matrix](testing.md) on physical hardware.

Select a generic iOS device and **Product → Archive**. Use Organizer to validate and distribute to App Store Connect. After processing, complete export compliance and invite internal TestFlight testers. External testing may require Beta App Review. Testers install Apple's TestFlight app and use the invitation from the team.

Before public review, supply a support URL, privacy policy, data collection disclosures for the selected build, screenshots, age rating and review notes explaining guest mode and hardware requirements. Confirm account deletion works if sync is enabled. Submit the selected build for review. Upload, TestFlight availability, approval and public release are separate milestones.

## Free Apple ID and phone testing

For the fastest UI test, open the running HTTPS preview in Safari on iPhone, sign in to the preview if prompted, tap **Share → Add to Home Screen**, choose **Open as Web App** if available, then tap **Add**. Open **Try PM5 demo**. Data is simulated and is never logged. This shortcut requires the preview to be online. It does not install native Bluetooth support.

For real Bluetooth with a free Apple ID, sign in under Xcode Settings → Accounts on a Mac. Select your **Personal Team** in the installation steps above. If the proposed identifier is taken, choose a unique development identifier. Trust the developer profile in iPhone Settings if prompted. Personal provisioning typically expires after seven days. Rebuild and install again from Xcode. No App Store Connect key is needed for this local route.

## Optional manual upload workflow

Only use after joining the Apple Developer Program, registering the app and merging reviewed changes to main. Protect the GitHub environment `app-store` with required reviewers and a main-only deployment rule. The workflow runs on a fresh hosted Mac. Do not run its temporary keychain script directly on a personal Mac.

- Add environment variables `APPLE_TEAM_ID`, `APPLE_ISSUER_ID` and `APPLE_KEY_ID`. Leave `ERGFLOW_ORIGIN` unset for guest mode or use your deployed API origin.
- Add encrypted environment secrets `APPLE_API_PRIVATE_KEY` (raw App Store Connect API key), `DISTRIBUTION_P12_BASE64`, `DISTRIBUTION_P12_PASSWORD` and `APPSTORE_PROFILE_BASE64`. Use an App Store distribution profile matching this certificate and bundle ID. Never put any of these values in source or issue comments.
- Under Actions choose **Upload signed iOS build → Run workflow** on main with a new numeric build number. Verify processing in App Store Connect before inviting testers. The workflow does not submit the app for public review. It has not been run with signing credentials.
