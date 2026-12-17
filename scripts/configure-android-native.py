#!/usr/bin/env python3
"""Install MusicKK's generated-project Android playback/share bridge after cap add."""
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

ROOT = Path("android")
MANIFEST = ROOT / "app/src/main/AndroidManifest.xml"
if not MANIFEST.is_file():
    sys.exit("Generated AndroidManifest.xml is missing; run npx cap add android first.")

ANDROID = "{http://schemas.android.com/apk/res/android}"
ET.register_namespace("android", "http://schemas.android.com/apk/res/android")
tree = ET.parse(MANIFEST)
root = tree.getroot()
app = root.find("application")
if app is None:
    sys.exit("Android manifest has no application element.")
activity = next((node for node in app.findall("activity") if node.get(ANDROID + "name", "").endswith("MainActivity")), None)
if activity is None:
    sys.exit("Could not locate Capacitor MainActivity in Android manifest.")

# Android 12+ requires explicit exported for activities with intent filters.
activity.set(ANDROID + "exported", "true")
activity.set(ANDROID + "launchMode", "singleTask")
activity.set(ANDROID + "configChanges", "orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation")

share_filter = None
for intent_filter in activity.findall("intent-filter"):
    actions = [n.get(ANDROID + "name") for n in intent_filter.findall("action")]
    mime_types = [n.get(ANDROID + "name") for n in intent_filter.findall("data")]
    if "android.intent.action.SEND" in actions and "text/plain" in mime_types:
        share_filter = intent_filter
        break
if share_filter is None:
    share_filter = ET.SubElement(activity, "intent-filter")
    ET.SubElement(share_filter, "action", {ANDROID + "name": "android.intent.action.SEND"})
    ET.SubElement(share_filter, "category", {ANDROID + "name": "android.intent.category.DEFAULT"})
    ET.SubElement(share_filter, "data", {ANDROID + "mimeType": "text/plain"})

for permission in ("android.permission.FOREGROUND_SERVICE", "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK"):
    if root.find(f"./uses-permission[@android:name='{permission}']", {"android": "http://schemas.android.com/apk/res/android"}) is None:
        permission_node = ET.Element("uses-permission", {ANDROID + "name": permission})
        root.insert(list(root).index(app), permission_node)
service = app.find("./service[@android:name='.MusicKKPlaybackService']", {"android": "http://schemas.android.com/apk/res/android"})
if service is None:
    ET.SubElement(app, "service", {
        ANDROID + "name": ".MusicKKPlaybackService",
        ANDROID + "exported": "false",
        ANDROID + "foregroundServiceType": "mediaPlayback",
        ANDROID + "stopWithTask": "false",
    })
tree.write(MANIFEST, encoding="utf-8", xml_declaration=True)

# Locate generated Capacitor MainActivity and register the bridge.
java_root = ROOT / "app/src/main/java"
main_files = list(java_root.rglob("MainActivity.java")) + list(java_root.rglob("MainActivity.kt"))
if len(main_files) != 1:
    sys.exit(f"Expected one generated MainActivity source, found {len(main_files)}.")
main = main_files[0]
source = main.read_text(encoding="utf-8")
package_match = re.search(r"^package\s+([\w.]+)\s*;", source, re.M)
if not package_match:
    sys.exit("Could not determine MainActivity package declaration.")
package = package_match.group(1)
plugin_import = f"import {package}.MusicKKPlaybackPlugin;"
if plugin_import not in source:
    # Insert after the complete package statement, including its semicolon.
    source = source[:package_match.end()] + "\n\n" + plugin_import + source[package_match.end():]
if "registerPlugin(MusicKKPlaybackPlugin.class)" not in source:
    source = re.sub(r"(public\s+class\s+MainActivity\s+extends\s+BridgeActivity\s*\{\s*)",
                    r"\1\n    @Override\n    public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(MusicKKPlaybackPlugin.class);\n        super.onCreate(savedInstanceState);\n    }\n", source, count=1)
if "registerPlugin(MusicKKPlaybackPlugin.class)" not in source:
    sys.exit("Could not safely register MusicKKPlaybackPlugin in MainActivity.")
main.write_text(source, encoding="utf-8")

pkg_dir = java_root.joinpath(*package.split("."))
pkg_dir.mkdir(parents=True, exist_ok=True)
(pkg_dir / "MusicKKPlaybackService.java").write_text(r'''package PACKAGE;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

public final class MusicKKPlaybackService extends Service {
    private static final String CHANNEL = "musick_playback_service";
    private static final int NOTIFICATION_ID = 8120;

    @Override public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL, "MusicKK playback", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Keeps active MusicKK audio playback available in the background.");
            channel.setSound(null, null);
            channel.enableVibration(false);
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL)
            : new Notification.Builder(this);
        builder.setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("MusicKK")
            .setContentText("Audio playback is active")
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .setVisibility(Notification.VISIBILITY_PUBLIC);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, builder.build(), android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, builder.build());
        }
        return START_NOT_STICKY;
    }

    @Override public void onTaskRemoved(Intent rootIntent) {
        // Do not stop: playback is expected to continue when the task is swiped away.
        super.onTaskRemoved(rootIntent);
    }

    @Override public void onDestroy() {
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
'''.replace("PACKAGE", package), encoding="utf-8")

(pkg_dir / "MusicKKPlaybackPlugin.java").write_text(r'''package PACKAGE;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MusicKKPlayback")
public final class MusicKKPlaybackPlugin extends Plugin {
    private String pendingShareText = "";

    @Override public void load() {
        super.load();
        captureShare(getActivity().getIntent());
    }

    @Override public void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        captureShare(intent);
    }

    private void captureShare(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) {
            Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (uri != null) text = uri.toString();
        }
        if (text == null || text.trim().isEmpty()) return;
        pendingShareText = text.trim();
        JSObject data = new JSObject();
        data.put("text", pendingShareText);
        notifyListeners("sharedText", data, false);
    }

    @PluginMethod public void getSharedText(PluginCall call) {
        JSObject result = new JSObject();
        result.put("text", pendingShareText);
        call.resolve(result);
        pendingShareText = "";
    }

    @PluginMethod public void startPlaybackService(PluginCall call) {
        try {
            Intent service = new Intent(getContext(), MusicKKPlaybackService.class);
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                getContext().startForegroundService(service);
            } else {
                getContext().startService(service);
            }
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not start Android background playback service", error);
        }
    }

    @PluginMethod public void stopPlaybackService(PluginCall call) {
        try {
            getContext().stopService(new Intent(getContext(), MusicKKPlaybackService.class));
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not stop Android background playback service", error);
        }
    }
}
'''.replace("PACKAGE", package), encoding="utf-8")

print("Installed MusicKK foreground playback and Android shared-text bridge.")
