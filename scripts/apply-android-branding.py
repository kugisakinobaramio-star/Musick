#!/usr/bin/env python3
"""Apply MusicKK launcher and native Android splash branding to generated Capacitor resources."""
from pathlib import Path
import json
import sys
import xml.etree.ElementTree as ET

res = Path("android/app/src/main/res")
if not res.is_dir():
    sys.exit("Generated Android resources directory is missing")

values = res / "values" / "strings.xml"
if not values.is_file():
    sys.exit("Generated Android strings.xml is missing")
tree = ET.parse(values)
root = tree.getroot()
app_name = root.find("./string[@name='app_name']")
if app_name is None:
    sys.exit("Could not find app_name in generated Android strings.xml")
app_name.text = "MusicKK"
tree.write(values, encoding="utf-8", xml_declaration=True)

drawable = res / "drawable"
drawable.mkdir(parents=True, exist_ok=True)
(drawable / "ic_musick_foreground.xml").write_text("""<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="128" android:viewportHeight="128">
<path android:strokeColor="#C4B5FD" android:strokeWidth="9" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M43,30c18,-12 37,-8 49,4v12c-14,-9 -31,-10 -49,0"/>
<path android:strokeColor="#C4B5FD" android:strokeWidth="10" android:strokeLineCap="round" android:pathData="M43,29v51"/>
<path android:fillColor="#C4B5FD" android:pathData="M58,88c0,9 -8,16 -18,16S22,97 22,88s8,-16 18,-16 18,7 18,16z"/>
<path android:strokeColor="#C4B5FD" android:strokeWidth="10" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M69,35v60M70,64l31,-26M70,64l31,30"/>
</vector>
""", encoding="utf-8")
(drawable / "ic_musick_background.xml").write_text("""<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle"><solid android:color="#0B0714"/></shape>
""", encoding="utf-8")

adaptive = res / "mipmap-anydpi-v26"
adaptive.mkdir(parents=True, exist_ok=True)
(adaptive / "ic_launcher.xml").write_text("""<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
<background android:drawable="@drawable/ic_musick_background"/>
<foreground android:drawable="@drawable/ic_musick_foreground"/>
</adaptive-icon>
""", encoding="utf-8")
(adaptive / "ic_launcher_round.xml").write_text((adaptive / "ic_launcher.xml").read_text(encoding="utf-8"), encoding="utf-8")

fallback = res / "mipmap-anydpi"
fallback.mkdir(parents=True, exist_ok=True)
(fallback / "ic_launcher.xml").write_text("""<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="128" android:viewportHeight="128">
<path android:fillColor="#0B0714" android:pathData="M0,0h128v128H0z"/>
<path android:strokeColor="#C4B5FD" android:strokeWidth="9" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M43,30c18,-12 37,-8 49,4v12c-14,-9 -31,-10 -49,0"/>
<path android:strokeColor="#C4B5FD" android:strokeWidth="10" android:strokeLineCap="round" android:pathData="M43,29v51"/>
<path android:fillColor="#C4B5FD" android:pathData="M58,88c0,9 -8,16 -18,16S22,97 22,88s8,-16 18,-16 18,7 18,16z"/>
<path android:strokeColor="#C4B5FD" android:strokeWidth="10" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M69,35v60M70,64l31,-26M70,64l31,30"/>
</vector>
""", encoding="utf-8")
(fallback / "ic_launcher_round.xml").write_text((fallback / "ic_launcher.xml").read_text(encoding="utf-8"), encoding="utf-8")

# Native launch artwork: Android 12+ uses the system splash with the launcher
# icon and a solid background; Android 11 and earlier use the centered layer-list.
(drawable / "musick_splash_icon.xml").write_text("""<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="128dp"
    android:height="128dp"
    android:viewportWidth="128"
    android:viewportHeight="128">
    <path android:strokeColor="#C4B5FD" android:strokeWidth="9" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M43,30c18,-12 37,-8 49,4v12c-14,-9 -31,-10 -49,0"/>
    <path android:strokeColor="#C4B5FD" android:strokeWidth="10" android:strokeLineCap="round" android:pathData="M43,29v51"/>
    <path android:fillColor="#C4B5FD" android:pathData="M58,88c0,9 -8,16 -18,16S22,97 22,88s8,-16 18,-16 18,7 18,16z"/>
    <path android:strokeColor="#C4B5FD" android:strokeWidth="10" android:strokeLineCap="round" android:strokeLineJoin="round" android:pathData="M69,35v60M70,64l31,-26M70,64l31,30"/>
</vector>
""", encoding="utf-8")
(drawable / "musick_launch_background.xml").write_text("""<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/musick_splash_background"/>
    <item
        android:width="112dp"
        android:height="112dp"
        android:gravity="center"
        android:drawable="@drawable/musick_splash_icon"/>
</layer-list>
""", encoding="utf-8")

colors = res / "values" / "colors.xml"
colors.parent.mkdir(parents=True, exist_ok=True)
if colors.exists():
    colors_tree = ET.parse(colors)
    colors_root = colors_tree.getroot()
else:
    colors_root = ET.Element("resources")
    colors_tree = ET.ElementTree(colors_root)
splash_color = colors_root.find("./color[@name='musick_splash_background']")
if splash_color is None:
    splash_color = ET.SubElement(colors_root, "color", {"name": "musick_splash_background"})
splash_color.text = "#0B0714"
colors_tree.write(colors, encoding="utf-8", xml_declaration=True)

styles = res / "values" / "styles.xml"
if not styles.is_file():
    sys.exit("Generated Android styles.xml is missing")
styles_tree = ET.parse(styles)
styles_root = styles_tree.getroot()
launch_theme = styles_root.find("./style[@name='AppTheme.NoActionBarLaunch']")
if launch_theme is None:
    sys.exit("Could not find AppTheme.NoActionBarLaunch in generated Android styles.xml")
def set_style_item(style, name, value):
    item = style.find(f"./item[@name='{name}']")
    if item is None:
        item = ET.SubElement(style, "item", {"name": name})
    item.text = value

set_style_item(launch_theme, "android:background", "@drawable/musick_launch_background")
set_style_item(launch_theme, "android:windowBackground", "@drawable/musick_launch_background")
set_style_item(launch_theme, "windowSplashScreenBackground", "@color/musick_splash_background")
set_style_item(launch_theme, "windowSplashScreenAnimatedIcon", "@drawable/musick_splash_icon")
set_style_item(launch_theme, "postSplashScreenTheme", "@style/AppTheme.NoActionBar")
styles_tree.write(styles, encoding="utf-8", xml_declaration=True)

# Enable the Google Credential Manager implementation in the native plugin.
# The Firebase Android app's google-services.json is supplied from CI configuration
# or added locally after registering package com.harmonia.music in Firebase Console.
variables = Path("android/variables.gradle")
if not variables.is_file():
    sys.exit("Generated Android variables.gradle is missing")
gradle_vars = variables.read_text(encoding="utf-8")
required_vars = {
    "rgcfaIncludeGoogle": "true",
    "androidxCredentialsVersion": "'1.3.0'",
    "androidxCredentialsPlayServicesAuthVersion": "'1.3.0'",
}
for key, value in required_vars.items():
    if key not in gradle_vars:
        gradle_vars = gradle_vars.replace("ext {", f"ext {{\n    {key} = {value}", 1)
variables.write_text(gradle_vars, encoding="utf-8")

google_services = Path("android/app/google-services.json")
if google_services.is_file():
    try:
        google_data = json.loads(google_services.read_text(encoding="utf-8"))
        expected_project = json.loads(Path("firebase-applet-config.json").read_text(encoding="utf-8")).get("projectId")
    except (OSError, json.JSONDecodeError) as exc:
        sys.exit(f"Firebase Android configuration is not valid JSON: {exc}")

    if google_data.get("project_info", {}).get("project_id") != expected_project:
        sys.exit("google-services.json belongs to a different Firebase project than firebase-applet-config.json")

    android_clients = [
        client for client in google_data.get("client", [])
        if client.get("client_info", {}).get("android_client_info", {}).get("package_name") == "com.harmonia.music"
    ]
    if not android_clients:
        sys.exit("google-services.json does not contain the Android package com.harmonia.music")
    web_client_ids = [
        oauth.get("client_id")
        for client in android_clients
        for oauth in client.get("oauth_client", [])
        if oauth.get("client_type") == 3 and oauth.get("client_id")
    ]
    if not web_client_ids:
        sys.exit("google-services.json is missing the Web OAuth client ID required by Credential Manager")

    root_gradle = Path("android/build.gradle")
    if not root_gradle.is_file():
        sys.exit("Generated Android root build.gradle is missing")
    root_text = root_gradle.read_text(encoding="utf-8")
    plugin_classpath = "classpath 'com.google.gms:google-services:4.4.4'"
    if plugin_classpath not in root_text:
        if "dependencies {" not in root_text:
            sys.exit("Could not find dependencies block in Android root build.gradle")
        root_text = root_text.replace(
            "dependencies {",
            "dependencies {\n        " + plugin_classpath,
            1,
        )
        root_gradle.write_text(root_text, encoding="utf-8")

    app_gradle = Path("android/app/build.gradle")
    if not app_gradle.is_file():
        sys.exit("Generated Android app/build.gradle is missing")
    app_text = app_gradle.read_text(encoding="utf-8")
    google_plugin = "apply plugin: 'com.google.gms.google-services'"
    if google_plugin not in app_text:
        app_gradle.write_text(app_text.rstrip() + "\n\n" + google_plugin + "\n", encoding="utf-8")
else:
    print("WARNING: google-services.json not supplied; Android Google sign-in requires Firebase Android app registration before runtime use.")

# Configure real native Android background playback: permissions, WakeLock/WifiLock plugin,
# notification prompt, and MainActivity WebView keep-alive during screen-off playback.
manifest_path = Path("android/app/src/main/AndroidManifest.xml")
if not manifest_path.is_file():
    sys.exit("Generated Android AndroidManifest.xml is missing")
ET.register_namespace("android", "http://schemas.android.com/apk/res/android")
ET.register_namespace("tools", "http://schemas.android.com/tools")
manifest_tree = ET.parse(manifest_path)
manifest_root = manifest_tree.getroot()
android_ns = "{http://schemas.android.com/apk/res/android}"
required_permissions = [
    "android.permission.INTERNET",
    "android.permission.ACCESS_NETWORK_STATE",
    "android.permission.WAKE_LOCK",
    "android.permission.ACCESS_WIFI_STATE",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
]
existing_perms = {
    elem.get(f"{android_ns}name")
    for elem in manifest_root.findall("uses-permission")
}
for perm in required_permissions:
    if perm not in existing_perms:
        ET.SubElement(manifest_root, "uses-permission", {f"{android_ns}name": perm})

# Ensure the media session service survives swiping away recents while playing.
app_elem = manifest_root.find("application")
if app_elem is not None:
    app_elem.set(f"{android_ns}usesCleartextTraffic", "false")
    existing_services = {
        svc.get(f"{android_ns}name")
        for svc in app_elem.findall("service")
    }
    media_svc_name = "com.capgo.mediasession.MediaSessionService"
    if media_svc_name not in existing_services:
        svc = ET.SubElement(app_elem, "service", {
            f"{android_ns}name": media_svc_name,
            f"{android_ns}enabled": "true",
            f"{android_ns}exported": "true",
            f"{android_ns}stopWithTask": "false",
            f"{android_ns}foregroundServiceType": "mediaPlayback",
        })
        intent_filter = ET.SubElement(svc, "intent-filter")
        ET.SubElement(intent_filter, "action", {f"{android_ns}name": "android.intent.action.MEDIA_BUTTON"})
manifest_tree.write(manifest_path, encoding="utf-8", xml_declaration=True)

java_pkg_dir = Path("android/app/src/main/java/com/harmonia/music")
java_pkg_dir.mkdir(parents=True, exist_ok=True)

(java_pkg_dir / "MusicKKBackgroundPlugin.java").write_text("""package com.harmonia.music;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MusicKKBackground")
public class MusicKKBackgroundPlugin extends Plugin {
    private static final int REQ_POST_NOTIFICATIONS = 4201;
    private static volatile boolean keepAliveActive = false;

    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;

    public static boolean isKeepAliveActive() {
        return keepAliveActive;
    }

    private synchronized void acquireLocks() {
        Context context = getContext();
        if (context == null) return;
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MusicKK::AudioPlayback");
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                // Bounded safety timeout (4 hours) refreshed on track updates.
                wakeLock.acquire(4L * 60L * 60L * 1000L);
            }
        } catch (Exception ignored) {}

        try {
            if (wifiLock == null) {
                WifiManager wm = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                        : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    wifiLock = wm.createWifiLock(mode, "MusicKK::StreamLock");
                    wifiLock.setReferenceCounted(false);
                }
            }
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Exception ignored) {}
    }

    private synchronized void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {}
        try {
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Exception ignored) {}
    }

    @PluginMethod
    public void setKeepAlive(PluginCall call) {
        boolean active = call.getBoolean("active", false);
        keepAliveActive = active;
        if (active) {
            acquireLocks();
        } else {
            releaseLocks();
        }
        JSObject res = new JSObject();
        res.put("active", keepAliveActive);
        call.resolve(res);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        JSObject res = new JSObject();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        Context context = getContext();
        if (context == null || getActivity() == null) {
            res.put("granted", false);
            call.resolve(res);
            return;
        }
        boolean granted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED;
        if (!granted) {
            ActivityCompat.requestPermissions(
                getActivity(),
                new String[] { Manifest.permission.POST_NOTIFICATIONS },
                REQ_POST_NOTIFICATIONS
            );
        }
        res.put("granted", granted);
        call.resolve(res);
    }

    @PluginMethod
    public void isIgnoringBatteryOptimizations(PluginCall call) {
        JSObject res = new JSObject();
        Context context = getContext();
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            res.put("ignoring", true);
            call.resolve(res);
            return;
        }
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        boolean ignoring = pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        res.put("ignoring", ignoring);
        call.resolve(res);
    }

    @SuppressLint("BatteryLife")
    @PluginMethod
    public void requestBatteryOptimizationExemption(PluginCall call) {
        JSObject res = new JSObject();
        Context context = getContext();
        if (context == null || getActivity() == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            res.put("requested", false);
            res.put("ignoring", true);
            call.resolve(res);
            return;
        }
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        boolean ignoring = pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        if (ignoring) {
            res.put("requested", false);
            res.put("ignoring", true);
            call.resolve(res);
            return;
        }
        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
            getActivity().startActivity(intent);
            res.put("requested", true);
            res.put("ignoring", false);
        } catch (Exception ignored) {
            res.put("requested", false);
            res.put("ignoring", false);
        }
        call.resolve(res);
    }

    @Override
    protected void handleOnDestroy() {
        keepAliveActive = false;
        releaseLocks();
        super.handleOnDestroy();
    }
}
""", encoding="utf-8")

(java_pkg_dir / "MainActivity.java").write_text("""package com.harmonia.music;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MusicKKBackgroundPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        // Keep audio playback, queue transitions, and AI Auto Radio timers alive
        // when the user locks the phone or switches apps.
        if (MusicKKBackgroundPlugin.isKeepAliveActive() && getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.resumeTimers();
            webView.onResume();
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (MusicKKBackgroundPlugin.isKeepAliveActive() && getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.resumeTimers();
            webView.onResume();
            webView.dispatchWindowVisibilityChanged(View.VISIBLE);
        }
    }
}
""", encoding="utf-8")

print("Applied MusicKK launcher branding, native background playback service/locks, and Firebase Google authentication build settings.")
