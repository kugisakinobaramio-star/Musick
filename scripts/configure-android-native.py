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

media_search_filter = None
for intent_filter in activity.findall("intent-filter"):
    actions = [n.get(ANDROID + "name") for n in intent_filter.findall("action")]
    if "android.media.action.MEDIA_PLAY_FROM_SEARCH" in actions:
        media_search_filter = intent_filter
        break
if media_search_filter is None:
    media_search_filter = ET.SubElement(activity, "intent-filter")
    ET.SubElement(media_search_filter, "action", {ANDROID + "name": "android.media.action.MEDIA_PLAY_FROM_SEARCH"})
    ET.SubElement(media_search_filter, "category", {ANDROID + "name": "android.intent.category.DEFAULT"})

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
(pkg_dir / "MusicKKPlaybackPlugin.java").write_text(r'''package PACKAGE;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(\n    name = "MusicKKPlayback",\n    permissions = {\n        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })\n    }\n)
public final class MusicKKPlaybackPlugin extends Plugin {
    private String pendingShareText = "";
    private JSObject pendingMediaSearch;

    @Override public void load() {
        super.load();
        captureShare(getActivity().getIntent());
        captureMediaSearch(getActivity().getIntent());
    }

    @Override public void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        captureShare(intent);
        captureMediaSearch(intent);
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

    private void captureMediaSearch(Intent intent) {
        if (intent == null || !"android.media.action.MEDIA_PLAY_FROM_SEARCH".equals(intent.getAction())) return;
        android.os.Bundle extras = intent.getExtras();
        String query = extras != null ? extras.getString(android.app.SearchManager.QUERY, "") : "";
        String focus = extras != null ? extras.getString(android.provider.MediaStore.EXTRA_MEDIA_FOCUS, "") : "";
        String title = extras != null ? extras.getString(android.provider.MediaStore.EXTRA_MEDIA_TITLE, "") : "";
        String artist = extras != null ? extras.getString(android.provider.MediaStore.EXTRA_MEDIA_ARTIST, "") : "";
        String album = extras != null ? extras.getString(android.provider.MediaStore.EXTRA_MEDIA_ALBUM, "") : "";
        String playlist = extras != null ? extras.getString("android.intent.extra.playlist", "") : "";
        JSObject request = new JSObject();
        request.put("query", query == null ? "" : query.trim());
        request.put("focus", focus == null ? "" : focus);
        request.put("title", title == null ? "" : title.trim());
        request.put("artist", artist == null ? "" : artist.trim());
        request.put("album", album == null ? "" : album.trim());
        request.put("playlist", playlist == null ? "" : playlist.trim());
        pendingMediaSearch = request;
        notifyListeners("mediaPlayFromSearch", request, false);
    }

    @PluginMethod public void getSharedText(PluginCall call) {
        JSObject result = new JSObject();
        result.put("text", pendingShareText);
        call.resolve(result);
        pendingShareText = "";
    }

    @PluginMethod public void getPendingMediaSearch(PluginCall call) {
        JSObject result = pendingMediaSearch;
        pendingMediaSearch = null;
        if (result == null) result = new JSObject();
        call.resolve(result);
    }
}
'''.replace("PACKAGE", package), encoding="utf-8")

 
# Install a real Android-owned Media3 player. The service, not the WebView,
# owns the decoder, audio focus, media session and playback notification.
for permission in (
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
    "android.permission.WAKE_LOCK",
    "android.permission.POST_NOTIFICATIONS",
):
    if not any(node.tag == "uses-permission" and node.get(ANDROID + "name") == permission for node in root.findall("uses-permission")):
        permission_node = ET.Element("uses-permission", {ANDROID + "name": permission})
        root.insert(list(root).index(app), permission_node)

service_name = package + ".MusicKKPlaybackService"
service = next((node for node in app.findall("service") if node.get(ANDROID + "name") in (".MusicKKPlaybackService", service_name)), None)
if service is None:
    service = ET.SubElement(app, "service")
service.set(ANDROID + "name", ".MusicKKPlaybackService")
service.set(ANDROID + "exported", "true")
service.set(ANDROID + "foregroundServiceType", "mediaPlayback")
if not any("androidx.media3.session.MediaSessionService" in [a.get(ANDROID + "name") for a in f.findall("action")] for f in service.findall("intent-filter")):
    intent_filter = ET.SubElement(service, "intent-filter")
    ET.SubElement(intent_filter, "action", {ANDROID + "name": "androidx.media3.session.MediaSessionService"})
tree.write(MANIFEST, encoding="utf-8", xml_declaration=True)

# Media3 stable release verified against AndroidX release notes.
gradle = ROOT / "app/build.gradle"
if not gradle.is_file():
    sys.exit("Expected generated Groovy app/build.gradle for Media3 dependencies.")
gradle_text = gradle.read_text(encoding="utf-8")
if "androidx.media3:media3-exoplayer" not in gradle_text:
    gradle_text = re.sub(
        r"dependencies\s*\{",
        'dependencies {\n    implementation "androidx.media3:media3-exoplayer:1.11.1"\n    implementation "androidx.media3:media3-session:1.11.1"\n    implementation "androidx.media3:media3-exoplayer-hls:1.11.1"',
        gradle_text,
        count=1,
    )
    gradle.write_text(gradle_text, encoding="utf-8")

service_source = r'''package PACKAGE;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import com.getcapacitor.JSObject;

public final class MusicKKPlaybackService extends MediaSessionService {
    public static final String ACTION_PLAY = "PACKAGE.action.PLAY";
    public static final String ACTION_PAUSE = "PACKAGE.action.PAUSE";
    public static final String ACTION_RESUME = "PACKAGE.action.RESUME";
    public static final String ACTION_SEEK = "PACKAGE.action.SEEK";
    public static final String ACTION_VOLUME = "PACKAGE.action.VOLUME";
    public static final String ACTION_STOP = "PACKAGE.action.STOP";
    private static volatile MusicKKPlaybackService instance;
    private ExoPlayer player;
    private MediaSession mediaSession;
    private volatile String lastError = "";
    private volatile boolean ended = false;

    @Override public void onCreate() {
        super.onCreate();
        instance = this;
        player = new ExoPlayer.Builder(this).setWakeMode(C.WAKE_MODE_LOCAL).build();
        AudioAttributes audioAttributes = new AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build();
        player.setAudioAttributes(audioAttributes, true);
        player.setHandleAudioBecomingNoisy(true);
        player.addListener(new Player.Listener() {
            @Override public void onPlaybackStateChanged(int state) {
                ended = state == Player.STATE_ENDED;
            }
            @Override public void onPlayerError(PlaybackException error) {
                lastError = error.getErrorCodeName();
            }
        });
        mediaSession = new MediaSession.Builder(this, player).build();
    }

    @Nullable @Override public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null) {
            String action = intent.getAction();
            if (ACTION_PLAY.equals(action)) {
                String url = intent.getStringExtra("url");
                if (url != null && (url.startsWith("https://") || url.startsWith("http://") || url.startsWith("content://"))) {
                    String title = intent.getStringExtra("title");
                    String artist = intent.getStringExtra("artist");
                    String album = intent.getStringExtra("album");
                    String artwork = intent.getStringExtra("artwork");
                    MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                        .setTitle(title == null ? "MusicKK" : title)
                        .setArtist(artist == null ? "" : artist)
                        .setAlbumTitle(album == null ? "" : album);
                    if (artwork != null && (artwork.startsWith("https://") || artwork.startsWith("http://"))) {
                        metadata.setArtworkUri(Uri.parse(artwork));
                    }
                    MediaItem item = new MediaItem.Builder()
                        .setUri(Uri.parse(url))
                        .setMediaMetadata(metadata.build())
                        .build();
                    player.setMediaItem(item);
                    player.prepare();
                    long position = Math.max(0L, intent.getLongExtra("positionMs", 0L));
                    if (position > 0) player.seekTo(position);
                    ended = false;
                    lastError = "";
                    player.play();
                }
            } else if (ACTION_PAUSE.equals(action)) {
                player.pause();
            } else if (ACTION_RESUME.equals(action)) {
                player.play();
            } else if (ACTION_SEEK.equals(action)) {
                player.seekTo(Math.max(0L, intent.getLongExtra("positionMs", 0L)));
            } else if (ACTION_VOLUME.equals(action)) {
                float volume = Math.max(0f, Math.min(1f, intent.getFloatExtra("volume", 1f)));
                player.setVolume(volume);
            } else if (ACTION_STOP.equals(action)) {
                player.stop();
                stopSelf();
            }
        }
        return super.onStartCommand(intent, flags, startId);
    }

    public JSObject snapshot() {
        JSObject state = new JSObject();
        state.put("isPlaying", player != null && player.getPlayWhenReady());
        state.put("position", player == null ? 0 : Math.max(0L, player.getCurrentPosition()) / 1000.0);
        long duration = player == null ? C.TIME_UNSET : player.getDuration();
        state.put("duration", duration == C.TIME_UNSET || duration < 0 ? 0 : duration / 1000.0);
        state.put("ended", ended);
        state.put("error", lastError);
        lastError = "";
        ended = false;
        return state;
    }

    public static MusicKKPlaybackService getInstance() { return instance; }

    @Override public void onDestroy() {
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        if (player != null) {
            player.release();
            player = null;
        }
        if (instance == this) instance = null;
        super.onDestroy();
    }
}
'''.replace("PACKAGE", package);
(pkg_dir / "MusicKKPlaybackService.java").write_text(service_source, encoding="utf-8")

plugin_file = pkg_dir / "MusicKKPlaybackPlugin.java"
plugin_source = plugin_file.read_text(encoding="utf-8")
plugin_source = plugin_source.replace(
    "import android.net.Uri;",
    "import android.net.Uri;\nimport android.content.Context;\nimport android.os.Bundle;\nimport android.os.Handler;\nimport android.os.Looper;"
)
plugin_methods = r'''
    private void sendServiceCommand(String action, Bundle extras, boolean foreground) {
        Intent intent = new Intent(getContext(), MusicKKPlaybackService.class);
        intent.setAction(action);
        if (extras != null) intent.putExtras(extras);
        if (foreground && android.os.Build.VERSION.SDK_INT >= 26) {
            getContext().startForegroundService(intent);
        } else {
            getContext().startService(intent);
        }
    }

    private void startNativePlayback(PluginCall call) {
        String url = call.getString("url", "");
        if (!(url.startsWith("https://") || url.startsWith("http://") || url.startsWith("content://"))) {
            call.reject("A valid playable media URL is required.");
            return;
        }
        Bundle extras = new Bundle();
        extras.putString("url", url);
        extras.putString("title", call.getString("title", "MusicKK"));
        extras.putString("artist", call.getString("artist", ""));
        extras.putString("album", call.getString("album", ""));
        extras.putString("artwork", call.getString("artwork", ""));
        extras.putLong("positionMs", Math.max(0L, Math.round(call.getDouble("position", 0.0) * 1000.0)));
        try {
            sendServiceCommand(MusicKKPlaybackService.ACTION_PLAY, extras, true);
            JSObject result = new JSObject();
            result.put("notificationsEnabled", Build.VERSION.SDK_INT < 33
                || getPermissionState("notifications") == PermissionState.GRANTED);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Could not start Android background playback.", error);
        }
    }

    @PluginMethod public void playNative(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33
                && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationPermissionCallback");
            return;
        }
        startNativePlayback(call);
    }

    @PermissionCallback
    private void notificationPermissionCallback(PluginCall call) {
        // Playback must remain available if the user declines notifications.
        // The result lets the UI explain why the system media notification is hidden.
        startNativePlayback(call);
    }

    @PluginMethod public void pauseNative(PluginCall call) {
        sendServiceCommand(MusicKKPlaybackService.ACTION_PAUSE, null, false);
        call.resolve();
    }

    @PluginMethod public void resumeNative(PluginCall call) {
        sendServiceCommand(MusicKKPlaybackService.ACTION_RESUME, null, false);
        call.resolve();
    }

    @PluginMethod public void seekNative(PluginCall call) {
        Bundle extras = new Bundle();
        extras.putLong("positionMs", Math.max(0L, Math.round(call.getDouble("position", 0.0) * 1000.0)));
        sendServiceCommand(MusicKKPlaybackService.ACTION_SEEK, extras, false);
        call.resolve();
    }

    @PluginMethod public void setNativeVolume(PluginCall call) {
        Bundle extras = new Bundle();
        extras.putFloat("volume", Math.max(0f, Math.min(1f, call.getDouble("volume", 1.0).floatValue())));
        sendServiceCommand(MusicKKPlaybackService.ACTION_VOLUME, extras, false);
        call.resolve();
    }

    @PluginMethod public void getNativeState(PluginCall call) {
        new Handler(Looper.getMainLooper()).post(() -> {
            MusicKKPlaybackService service = MusicKKPlaybackService.getInstance();
            if (service == null) {
                JSObject empty = new JSObject();
                empty.put("isPlaying", false);
                empty.put("position", 0);
                empty.put("duration", 0);
                empty.put("ended", false);
                empty.put("error", "");
                call.resolve(empty);
            } else {
                call.resolve(service.snapshot());
            }
        });
    }
'''
if "playNative(PluginCall call)" not in plugin_source:
    plugin_source = plugin_source.rsplit("}", 1)[0] + plugin_methods + "\n}\n"
plugin_file.write_text(plugin_source, encoding="utf-8")

