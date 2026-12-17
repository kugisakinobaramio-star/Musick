#!/usr/bin/env python3
"""Verify generated Android foreground playback and Spotify share integration."""
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

manifest = Path("android/app/src/main/AndroidManifest.xml")
if not manifest.is_file():
    sys.exit("Android manifest is missing")
root = ET.parse(manifest).getroot()
android = "{http://schemas.android.com/apk/res/android}"
activity = next((a for a in root.findall("./application/activity") if a.get(android + "name", "").endswith("MainActivity")), None)
if activity is None:
    sys.exit("Capacitor MainActivity is missing")
if activity.get(android + "launchMode") != "singleTask":
    sys.exit("MainActivity must use singleTask to receive new Spotify share intents")
if not any(
    "android.intent.action.SEND" in [n.get(android + "name") for n in f.findall("action")]
    and "text/plain" in [n.get(android + "mimeType") for n in f.findall("data")]
    for f in activity.findall("intent-filter")
):
    sys.exit("Spotify ACTION_SEND text/plain intent filter is missing")
permissions = {p.get(android + "name") for p in root.findall("uses-permission")}
for permission in ("android.permission.FOREGROUND_SERVICE", "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK"):
    if permission not in permissions:
        sys.exit(f"Missing permission: {permission}")
service = root.find("./application/service[@android:name='.MusicKKPlaybackService']", {"android": "http://schemas.android.com/apk/res/android"})
if service is None or service.get(android + "foregroundServiceType") != "mediaPlayback":
    sys.exit("MusicKK mediaPlayback foreground service is missing or misconfigured")
java = list(Path("android/app/src/main/java").rglob("MusicKKPlaybackService.java"))
plugins = list(Path("android/app/src/main/java").rglob("MusicKKPlaybackPlugin.java"))
activities = list(Path("android/app/src/main/java").rglob("MainActivity.java"))
if len(java) != 1 or len(plugins) != 1 or len(activities) != 1:
    sys.exit("Expected generated service, Capacitor plugin and MainActivity Java sources")
plugin_text = plugins[0].read_text(encoding="utf-8")
main_text = activities[0].read_text(encoding="utf-8")
if "getSharedText" not in plugin_text or "sharedText" not in plugin_text:
    sys.exit("Native shared-text handoff is missing")
if "startPlaybackService" not in plugin_text or "stopPlaybackService" not in plugin_text:
    sys.exit("Native playback service controls are missing")
if "registerPlugin(MusicKKPlaybackPlugin.class)" not in main_text:
    sys.exit("Native MusicKK plugin is not registered in MainActivity")
print("MusicKK Android playback service and Spotify share bridge verified.")
