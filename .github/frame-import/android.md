## Android APK

FRAME (`com.frame.videoeditor`) runs the bundled editor in Capacitor on Android 10+ phones and tablets. Update Android System WebView (Chromium 120 or newer). The editor runs locally; only the optional Highlands photos need internet. Clearing app storage or uninstalling deletes local projects.

Install Node 22.12+ and Android Studio with JDK 21, Android SDK Platform 36, Build Tools 35.0.0, and Platform Tools. For terminal builds, set `JAVA_HOME` to JDK 21 and `ANDROID_HOME` to the SDK directory. From the repository root:

```sh
npm install
npm run build
npx cap sync android
npx cap open android
```

Wait for Gradle sync, select the `app` configuration and a device, then press Run. Repeat the build and sync commands after changing web code. To build without opening Studio, run `./android/gradlew -p android :app:assembleDebug` (on Windows use `android\gradlew.bat`). Install `android/app/build/outputs/apk/debug/app-debug.apk` using `adb install -r android/app/build/outputs/apk/debug/app-debug.apk` or open the APK on the device. Android requires the same signing key for updates. Debug builds from different machines may use different keys. Back up your originals before switching builds.

Every push to `main` builds a debug APK. To start another build manually, select **Actions → FRAME debug APK → Run workflow** on GitHub. Open the completed run and download `FRAME-debug` under Artifacts. Unzip it to get `app-debug.apk`. The workflow also compiles the test APK. It does not run a device test or use a release key.

### Test on Android

On a dedicated test device with USB debugging enabled, run `./android/gradlew -p android :app:connectedDebugAndroidTest`. The test opens FRAME, renders a title, checks for published AVC and AAC samples in Downloads and re-imports the MP4 through the file input. It bypasses the picker UI. Gradle may uninstall the test app and erase its projects.

Also test the system picker manually: start a new project, tap Import and select a short H.264/AAC MP4, an image and an audio file. Android grants access only to the selected files. Drag thumbnails onto compatible lanes or tap +. Drag a clip to move, drag its edges to trim, swipe empty space to pan, scrub the ruler, and pinch to zoom. Tap Edit to change clip properties on narrow screens. Rotate the device, reopen the project and check playback. Export MP4 / AVC / AAC at 720p, 30 fps with FRAME in the foreground. Open the result in Files → Downloads and check both picture and sound. Cancel another render and check that no partial file appears.

Android writes directly to MediaStore Downloads without broad storage permissions or the browser's 400 MB download buffer. If WebCodecs lacks AVC encoding, the bundled software encoder handles up to 1920 × 1080 pixels at 30 fps and can be slower. Import falls back to the device video player and Web Audio when WebCodecs cannot decode a track. Device codecs, RAM and free space still limit which projects can render.

### Sign a release APK

1. Increase `versionCode` and update `versionName` in `android/app/build.gradle` for each release. Build and sync the editor as above.
2. In Android Studio, choose **Build → Generate Signed Bundle / APK → APK** and select `app`.
3. Select your release keystore and alias, or create a new key outside the repository. Store the keystore and passwords securely. Future updates must use the same key.
4. Select the `release` variant, choose the destination, and finish. Use Studio's Locate link to find the signed APK. Verify with `apksigner verify --verbose --print-certs path/to/app-release.apk` from Android SDK Build Tools. A plain `assembleRelease` build is unsigned.

