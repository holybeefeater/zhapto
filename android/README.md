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

## Editions

| Edition | Live reader | Where it goes |
|---|---|---|
| `lite` | no | The download on /android/. Play Protect's enhanced fraud protection (India) blocks sideloaded apps that declare an accessibility service; Lite declares none, so it installs. |
| `full` | yes | Google Play only, after the accessibility declaration is approved. |

## Build and test

```bash
echo "sdk.dir=$ANDROID_HOME" > local.properties
./gradlew testLiteDebugUnitTest testFullDebugUnitTest lintLiteRelease lintFullRelease
# signed builds: the release keystore is kept outside the repository
export ZHAPTO_KEYSTORE=/path/to/zhapto-release.jks ZHAPTO_KEYSTORE_PASSWORD=...
./gradlew assembleLiteRelease bundleFullRelease
```

`app/build/outputs/apk/lite/release/app-lite-release.apk` is published at `/zhapto-android.apk`.
Keep the keystore: every update must be signed with the same key (or enrol it in Play App Signing as the upload key).

## Before Google Play

* Sign a release build with your own upload key (`./gradlew bundleRelease` + Play App Signing).
* Declare the accessibility service in Play Console (it is not an accessibility tool; `isAccessibilityTool=false`) and
  use the disclosure text from `DisclosureActivity`. Play may still refuse it; the bubble and share modes do not need it.
* Declare the `mediaProjection` foreground service type and the overlay permission use.
