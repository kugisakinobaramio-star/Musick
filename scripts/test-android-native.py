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
print("MusicKK Android Spotify share and Assistant media-search integration verified.")

service = Path("android/app/src/main/java").rglob("MusicKKPlaybackService.java")
services = list(service)
gradle = Path("android/app/build.gradle")
gradle_text = gradle.read_text(encoding="utf-8") if gradle.is_file() else ""
if len(services) != 1:
    sys.exit("Android Media3 playback service is missing")
service_text = services[0].read_text(encoding="utf-8")
for required in ("MediaSessionService", "ExoPlayer", "setAudioAttributes", "setHandleAudioBecomingNoisy", "setWakeMode(C.WAKE_MODE_LOCAL)", "onGetSession", "ACTION_PLAY"):
    if required not in service_text:
        sys.exit(f"Media3 background playback service is missing: {required}")
for required in ("media3-exoplayer:1.11.1", "media3-session:1.11.1", "media3-exoplayer-hls:1.11.1"):
    if required not in gradle_text:
        sys.exit(f"Media3 Gradle dependency is missing: {required}")
if not any(node.tag == "service" and node.get(android + "name") == ".MusicKKPlaybackService"
           and node.get(android + "foregroundServiceType") == "mediaPlayback"
           for node in root.findall("./application/service")):
    sys.exit("Media3 foreground media-playback service manifest entry is missing")
permissions = [node.get(android + "name") for node in root.findall("uses-permission")]
for required in ("android.permission.FOREGROUND_SERVICE", "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK", "android.permission.POST_NOTIFICATIONS"):
    if required not in permissions:
        sys.exit(f"Required Android foreground service permission is missing: {required}")
for required in ("playNative", "pauseNative", "resumeNative", "seekNative", "getNativeState"):
    if required not in plugin_text:
        sys.exit(f"Native Media3 bridge is missing: {required}")
for required in ("requestPermissionForAlias", "notificationPermissionCallback", "PermissionState.GRANTED", "POST_NOTIFICATIONS"):
    if required not in plugin_text:
        sys.exit(f"Android notification permission flow is missing: {required}")
if "@Permission(alias = \"notifications\"" not in plugin_text:
    sys.exit("Capacitor notification permission alias is not declared")
print("MusicKK Android Media3 background playback integration verified.")

app_source = Path("src/App.tsx").read_text(encoding="utf-8")
for required in (
    "MusicKKPlayback.playNative(",
    "MusicKKPlayback.getNativeState()",
    "MusicKKPlayback.pauseNative()",
    "MusicKKPlayback.resumeNative()",
    "MusicKKPlayback.seekNative(",
):
    if required not in app_source:
        sys.exit(f"Android app is not wired to native playback: {required}")
if "activeEngineRef.current = 'native'" not in app_source:
    sys.exit("Android native playback engine is never selected by the app")
if "result?.notificationsEnabled === false" not in app_source:
    sys.exit("App does not explain when Android notification permission is disabled")
print("MusicKK Android app-to-Media3 playback routing verified.")
