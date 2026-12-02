# Zhapto for Android

Checks shopping apps from inside the app, against the 13 dark patterns in the CCPA Guidelines, 2023.

| Way in | How it reads | Permission |
|---|---|---|
| Check-this-screen bubble | Screen capture the person approves each session, then on-device text recognition | Display over other apps, screen capture (foreground service) |
| Live reader (opt-in) | Accessibility tree of Zepto, Blinkit, Swiggy, BigBasket, BookMyShow only | Accessibility service, after a full disclosure screen |
| Share screenshots | On-device text recognition | None |

All three hand the text to `app/src/main/assets/zhapto-core.js`, a bundle of the website's own engine, checklist and bill
reader (`node scripts/build_android_core.mjs`; `web/tests/android-core.test.mjs` proves it matches the website). The app
has **no internet permission** (ML Kit's network permissions are removed in the manifest); text recognition runs in
Google Play services on the phone.

## Build and test

```bash
echo "sdk.dir=$ANDROID_HOME" > local.properties
./gradlew testDebugUnitTest assembleDebug lintDebug
```

`app/build/outputs/apk/debug/app-debug.apk` is the test build published at `/zhapto-android.apk`.

## Before Google Play

* Sign a release build with your own upload key (`./gradlew bundleRelease` + Play App Signing).
* Declare the accessibility service in Play Console (it is not an accessibility tool; `isAccessibilityTool=false`) and
  use the disclosure text from `DisclosureActivity`. Play may still refuse it; the bubble and share modes do not need it.
* Declare the `mediaProjection` foreground service type and the overlay permission use.
