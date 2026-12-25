#!/usr/bin/env python3
"""Verify the generated Android project contains valid MusicKK launch branding."""
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

res = Path("android/app/src/main/res")
required = [
    res / "drawable" / "musick_splash_icon.xml",
    res / "drawable" / "musick_launch_background.xml",
    res / "values" / "colors.xml",
    res / "values" / "styles.xml",
]
missing = [str(path) for path in required if not path.is_file()]
if missing:
    sys.exit("Missing MusicKK splash resources: " + ", ".join(missing))

for path in required:
    ET.parse(path)

colors = ET.parse(res / "values" / "colors.xml").getroot()
color = colors.find("./color[@name='musick_splash_background']")
if color is None or (color.text or "").strip().lower() != "#0B0714":
    sys.exit("MusicKK splash background color is missing or incorrect")

styles = ET.parse(res / "values" / "styles.xml").getroot()
theme = styles.find("./style[@name='AppTheme.NoActionBarLaunch']")
if theme is None:
    sys.exit("MusicKK launch theme is missing")
if theme.get("parent") != "Theme.SplashScreen":
    sys.exit("MusicKK launch theme must use the generated AndroidX splash theme")
expected = {
    "android:background": "@drawable/musick_launch_background",
    "android:windowBackground": "@drawable/musick_launch_background",
    "windowSplashScreenBackground": "@color/musick_splash_background",
    "windowSplashScreenAnimatedIcon": "@drawable/musick_splash_icon",
    "postSplashScreenTheme": "@style/AppTheme.NoActionBar",
}
for name, value in expected.items():
    item = theme.find(f"./item[@name='{name}']")
    if item is None or (item.text or "").strip() != value:
        sys.exit(f"Incorrect launch theme item: {name}")

strings = ET.parse(res / "values" / "strings.xml").getroot()
launcher = res / "drawable" / "ic_musick_foreground.xml"
adaptive_launcher = res / "mipmap-anydpi-v26" / "ic_launcher.xml"
if not launcher.is_file() or not adaptive_launcher.is_file():
    sys.exit("MusicKK launcher icon resources are missing")
launcher_text = launcher.read_text(encoding="utf-8")
if "#C4B5FD" not in launcher_text or "M43,22" not in launcher_text:
    sys.exit("MusicKK launcher icon does not contain the refreshed violet music mark")

label = strings.find("./string[@name='app_name']")
if label is None or (label.text or "").strip() != "MusicKK":
    sys.exit("Android launcher label must be MusicKK")

variables = Path("android/variables.gradle")
if not variables.is_file():
    sys.exit("Android variables.gradle is missing")
gradle_vars = variables.read_text(encoding="utf-8")
for key in ["rgcfaIncludeGoogle", "androidxCredentialsVersion", "androidxCredentialsPlayServicesAuthVersion"]:
    if key not in gradle_vars:
        sys.exit(f"Native Google authentication Gradle setting is missing: {key}")

google_services = Path("android/app/google-services.json")
app_gradle = Path("android/app/build.gradle")
if google_services.is_file():
    root_gradle = Path("android/build.gradle")
    if not root_gradle.is_file() or "com.google.gms:google-services" not in root_gradle.read_text(encoding="utf-8"):
        sys.exit("google-services.json exists but the Google Services Gradle classpath is missing")
    if not app_gradle.is_file() or "com.google.gms.google-services" not in app_gradle.read_text(encoding="utf-8"):
        sys.exit("google-services.json exists but the Google Services Gradle plugin is not applied")

manifest_path = Path("android/app/src/main/AndroidManifest.xml")
if not manifest_path.is_file():
    sys.exit("AndroidManifest.xml is missing")
manifest_root = ET.parse(manifest_path).getroot()
android_ns = "{http://schemas.android.com/apk/res/android}"
perms = {el.get(f"{android_ns}name") for el in manifest_root.findall("uses-permission")}
for required_perm in [
    "android.permission.WAKE_LOCK",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
    "android.permission.POST_NOTIFICATIONS",
]:
    if required_perm not in perms:
        sys.exit(f"Missing required background playback permission: {required_perm}")

main_activity = Path("android/app/src/main/java/com/harmonia/music/MainActivity.java")
bg_plugin = Path("android/app/src/main/java/com/harmonia/music/MusicKKBackgroundPlugin.java")
if not main_activity.is_file() or "MusicKKBackgroundPlugin" not in main_activity.read_text(encoding="utf-8"):
    sys.exit("MainActivity.java is missing the MusicKK background playback plugin patch")
if not bg_plugin.is_file() or "PARTIAL_WAKE_LOCK" not in bg_plugin.read_text(encoding="utf-8"):
    sys.exit("MusicKKBackgroundPlugin.java is missing WakeLock background playback support")

print("MusicKK Android splash resources, native background playback service, and Firebase authentication build settings verified.")
