# We Talk Native (Android preview)

A React Native client for Zenn257920/couple-chat (We Talk). It renders Android controls and talks to the existing HTTPS Next.js API; it does not embed a WebView. This is a separate mobile project: copy this folder into the existing repo as `mobile/` or use it as its own repo. No web code, database, or production deployment changes are required for the included client routes.

## What's included

- Existing email/password accounts, OTP signup, and sending password reset email (the reset link opens the existing website).
- Existing friends and chats, friend search and requests, direct and group chat.
- Foreground polling, presence, typing, read markers, text messages, replies, edits, reactions, a full-screen photo viewer, and voice messages with a preview before sending.
- The familiar four-tab We Talk layout, All Chats and Groups folders, circular avatars, and the existing Together date on a supported room. Device-local chat wallpaper choices and profile photo controls are included.
- Signed Better Auth session cookie stored in Android-backed SecureStore. Only the exact cookie is persisted, and only sent to the configured HTTPS origin. No database URL, API key, Firebase config, session cookie, or user data is included in this project.

Android-first. The preview package ID is `com.kaung.wetalk.nativepreview`, so it installs alongside the old `com.kaung.lovechat` WebView app and does not overwrite it. The same server account can be used, but you must sign in again. Preview APKs use Expo's debug signing. Do not publish as-is. For production, create/use a private signing key and coordinate the package ID, signing and versionCode with the intended distribution. Do not reuse a public debug keystore for a production release.

**Not included:** Google sign-in, background FCM/push delivery, and migration of a wallpaper selection from the old WebView app (choose it again in Settings). Google sign-in needs a native OAuth/redirect integration. Push requires Firebase configuration for the chosen package ID, device token registration and revocation on sign-out, and a two-device notification test; don't copy the Capacitor package's configuration. Messages load/update while the app is open. The existing web app is unaffected.

## Build and install

Node 20.19+ (22 recommended), JDK 17, Android SDK 36, Build Tools 35.0.0 and 36.0.0, NDK 27.1.12297006. Set `ANDROID_HOME` to your SDK path. Android Studio can install the SDK components.

```sh
npm ci
npm test
npx expo prebuild --platform android --no-install
./android/gradlew -p android :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=2
```

The standalone preview APK is `android/app/build/outputs/apk/release/app-release.apk` (64-bit ARM Android, no Metro server required). On Windows use `android\gradlew.bat`. Alternatively use the included manual GitHub Actions workflow if you put this project in its own repo. For an existing repo with a `mobile/` subdirectory, move the workflow to that repo's root, set Node's cache dependency path to `mobile/package-lock.json`, run npm/Gradle in `mobile/`, and adjust the APK upload path.

The app defaults to the existing We Talk site. To test safely, copy `.env.example` to `.env.local`, set `EXPO_PUBLIC_WE_TALK_URL` to an HTTPS staging origin with isolated Better Auth, database, email and media data, and rebuild. Ensure Better Auth trusts that staging origin for reset links. Never use production accounts for automated smoke tests.

## Safe smoke check

Use two dedicated accounts on the isolated staging server and an Android device. Verify OTP signup, email login, app restart and session restoration, friend request and acceptance, DM/group creation, text send/read/reply, edit/reaction, photo and audio, sign-out and denied session access. Unit tests are limited to API host/header behavior and message display helpers; they do not demonstrate a successful real sign-in or two-device chat. Test a fresh install and sign-out before distributing.
