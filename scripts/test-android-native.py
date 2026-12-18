#!/usr/bin/env python3
"""Verify Android Spotify share and Assistant media-search intent integration."""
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
    sys.exit("MainActivity must use singleTask to receive new intents")

filters = activity.findall("intent-filter")
if not any(
    "android.intent.action.SEND" in [n.get(android + "name") for n in f.findall("action")]
    and "text/plain" in [n.get(android + "mimeType") for n in f.findall("data")]
    for f in filters
):
    sys.exit("Spotify ACTION_SEND text/plain intent filter is missing")
if not any(
    "android.media.action.MEDIA_PLAY_FROM_SEARCH" in [n.get(android + "name") for n in f.findall("action")]
    and "android.intent.category.DEFAULT" in [n.get(android + "name") for n in f.findall("category")]
    for f in filters
):
    sys.exit("Android Assistant MEDIA_PLAY_FROM_SEARCH intent filter is missing")

plugins = list(Path("android/app/src/main/java").rglob("MusicKKPlaybackPlugin.java"))
activities = list(Path("android/app/src/main/java").rglob("MainActivity.java"))
if len(plugins) != 1 or len(activities) != 1:
    sys.exit("Expected generated Capacitor plugin and MainActivity Java sources")
plugin_text = plugins[0].read_text(encoding="utf-8")
main_text = activities[0].read_text(encoding="utf-8")
for required in ("getSharedText", "sharedText", "getPendingMediaSearch", "mediaPlayFromSearch", "MEDIA_PLAY_FROM_SEARCH"):
    if required not in plugin_text:
        sys.exit(f"Native Android bridge is missing: {required}")
if "registerPlugin(MusicKKPlaybackPlugin.class)" not in main_text:
    sys.exit("Native MusicKK plugin is not registered in MainActivity")
if "MusicKKPlaybackService" in plugin_text or list(Path("android/app/src/main/java").rglob("MusicKKPlaybackService.java")):
    sys.exit("Redundant generic foreground service must not duplicate the MediaSession plugin service")
print("MusicKK Android Spotify share and Assistant media-search integration verified.")
