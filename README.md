# Ergflow

Ergflow is a web and iPhone interval trainer for rowing, skiing, cycling and running. Build a workout, follow the timer, review weekly totals and share individual results with a coach. The PM5 screen displays live data from a selected Concept2 monitor.

**Release status** — development builds. The iOS project requires signing for an iPhone. No App Store or TestFlight release has been published. Physical PM5 testing is outstanding on all three machines. The default iOS build works in guest mode.

## Start on the web

Install Node.js 24 and run these commands from the repository root.

```sh
npm ci
npm test
npm start
```

Open [the homepage](http://127.0.0.1:8080/). Choose **Workouts → Power intervals → Start workout**. Use **Complete distance** at the end of each effort. Choose **Finish** to end early and **Save result** to add the session to the logbook.

Firebase Hosting supports email/password sign-up and sign-in, password reset, per-user workout and result sync, and secure Firestore rules. Account emails are visible to the project owner at **Firebase Console → Authentication → Users**; workout profiles are in **Firestore → users**. No public user directory or admin endpoint is exposed. Guest workouts stay in the browser until an athlete signs in. The optional Node server remains for local development and its legacy coaching API.

## Documentation

| Goal | Guide |
|---|---|
| Build intervals, log results, invite athletes | [Athlete and coach guide](docs/guide.md) |
| Install a development build on an iPhone, pair a PM5, prepare TestFlight | [iOS and Bluetooth](docs/ios.md) |
| Understand the timer, API, storage and privacy | [Architecture and data](docs/architecture.md) |
| Run automated tests and check real equipment | [Verification checklist](docs/testing.md) |
| Deploy, back up, recover and roll back | [Operations](docs/operations.md) |

To build the Firebase Hosting edition, run `npm run build:firebase`. It bundles the Firebase SDK into the site. Deploy Hosting and the owner-only Firestore rules with Firebase CLI. Project setup, account inspection and deployment are covered in [Operations](docs/operations.md). Coach invitations and coach sharing are not enabled in the Firebase account flow yet.

See [GitHub issues](https://github.com/nishanthulwan47/ergflow/issues) for current work. The original `issues.json` is a planning snapshot. Ergflow is an independent project. Live metrics are read-only. Machine programming, automatic PM5 result verification and leaderboards are outside this build.
