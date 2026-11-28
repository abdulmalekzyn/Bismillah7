package com.bismillah.husoon;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognitionService;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.HashMap;
import java.util.Map;

/**
 * Thin native shell: the whole UI lives in assets/www and is served to the WebView from a private
 * https origin (so IndexedDB, microphone capture and ES modules all work as in a secure context).
 */
public class MainActivity extends Activity {
    private static final String HOST = "app.husoon.local";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int REQ_FILE = 1, REQ_SAVE = 2, REQ_MIC = 3, REQ_NOTIF = 4, REQ_SR = 5;

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingMic;
    private byte[] pendingSave;
    private Downloader downloader;
    // tasmee': continuous speech recognition (restarted after every utterance while active)
    private SpeechRecognizer recognizer;
    private boolean srActive;
    private String srLang = "ar-SA";
    private int srNetErrors;
    /** Recognition engines to try, best first; srTry is the one in use. */
    private List<ComponentName> srEngines = new ArrayList<>();
    private int srTry;
    private ComponentName srPinned; // engine chosen by the user, if any
    private boolean srOnDevice;     // the current attempt is the on-device recognizer
    private boolean srHeard;        // this engine produced text at least once
    private int srLangIdx;          // which spelling of the language is being tried (ar-SA, then ar)
    private int srClientRetry;      // times this engine was rebuilt after ERROR_CLIENT
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    /** Hosts the page may read text from through the bridge (they do not all allow cross-origin reads). */
    private static final String[] HTTP_HOSTS = {"www.mp3quran.net", "mp3quran.net"};

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        // follow the phone's font size (for weak eyes), within what the layout can take
        float fs = getResources().getConfiguration().fontScale;
        s.setTextZoom(Math.max(85, Math.min(130, Math.round(fs * 100))));
        // the page has its own light/dark themes: never let the WebView darken it by itself
        if (Build.VERSION.SDK_INT >= 33) s.setAlgorithmicDarkeningAllowed(false);
        else if (Build.VERSION.SDK_INT >= 29) forceDarkOff(s);
        downloader = new Downloader(new File(getFilesDir(), "dl"), (job, done, total, failed, finished) ->
                runOnUiThread(() -> {
                    if (web != null) web.evaluateJavascript("window.onDl&&window.onDl(" + org.json.JSONObject.quote(job) + "," + done + "," + total + "," + failed + "," + finished + ")", null);
                }));
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Bridge(), "Android");
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
        Reminders.scheduleAll(this);
    }

    @SuppressWarnings("deprecation")
    private static void forceDarkOff(WebSettings s) {
        s.setForceDark(WebSettings.FORCE_DARK_OFF);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (srActive) {
            srStopNow();
            js("window.onSr&&window.onSr('error','paused')");
        }
    }

    /* ---------- speech recognition ---------- */

    /** Every installed speech-recognition service (Google, Samsung, ...), the system default first. */
    private List<ResolveInfo> srServices() {
        List<ResolveInfo> all = getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0);
        return all == null ? new ArrayList<>() : all;
    }

    private CharSequence srLabel(ResolveInfo r) {
        try {
            CharSequence l = r.serviceInfo.applicationInfo.loadLabel(getPackageManager());
            if (l != null && l.length() > 0) return l;
        } catch (Exception ignored) {
        }
        return r.serviceInfo.packageName;
    }

    /** The order to try: the user's choice, then the default service, then Google, then the rest. */
    private void srBuildEngines() {
        srEngines = new ArrayList<>();
        if (srPinned != null) srEngines.add(srPinned);
        // the system's own choice (what the phone's voice typing uses) is the most likely to work: ask for it without naming a service
        else if (SpeechRecognizer.isRecognitionAvailable(this)) srEngines.add(null);
        String def = Settings.Secure.getString(getContentResolver(), "voice_recognition_service");
        ComponentName defc = def == null ? null : ComponentName.unflattenFromString(def);
        if (defc != null && !defc.equals(srPinned) && !srEngines.contains(null)) srEngines.add(defc);
        for (ResolveInfo r : srServices()) {
            ComponentName c = new ComponentName(r.serviceInfo.packageName, r.serviceInfo.name);
            if (!srEngines.contains(c) && r.serviceInfo.packageName.contains("google")) srEngines.add(c);
        }
        for (ResolveInfo r : srServices()) {
            ComponentName c = new ComponentName(r.serviceInfo.packageName, r.serviceInfo.name);
            if (!srEngines.contains(c)) srEngines.add(c);
        }
    }

    private void srStartNow() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_SR);
            return;
        }
        srBuildEngines();
        boolean onDevice = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(this);
        if (srEngines.isEmpty() && !onDevice) {
            js("window.onSr&&window.onSr('error','unavailable')");
            return;
        }
        srActive = true;
        srNetErrors = 0;
        srTry = 0;
        srLangIdx = 0;
        srClientRetry = 0;
        // ONE beep, ours: the system sounds are muted first, because the recogniser beeps at every start and stop
        // (after every pause), and then the listening begins
        srBeep();
        main.postDelayed(() -> { if (srActive) { srMute(true); srCreate(); srListen(); } }, 220);
    }

    private void srBeep() {
        try {
            final ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_MUSIC, 60);
            tg.startTone(ToneGenerator.TONE_PROP_BEEP, 140);
            main.postDelayed(tg::release, 400);
        } catch (Throwable ignored) {
        }
    }

    /** Builds the recognizer for attempt srTry; falls back to the on-device one after the services. */
    private void srCreate() {
        if (recognizer != null) {
            try {
                recognizer.destroy();
            } catch (Exception ignored) {
            }
            recognizer = null;
        }
        srHeard = false;
        srClientRetry = 0;
        srOnDevice = srTry >= srEngines.size();
        if (srOnDevice) recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(this);
        else if (srEngines.get(srTry) == null) recognizer = SpeechRecognizer.createSpeechRecognizer(this);
        else recognizer = SpeechRecognizer.createSpeechRecognizer(this, srEngines.get(srTry));
        recognizer.setRecognitionListener(new SrListener());
        js("window.onSr&&window.onSr('engine'," + org.json.JSONObject.quote(srEngineName()) + ")");
    }

    private String srEngineName() {
        if (srOnDevice) return "on-device";
        if (srTry >= srEngines.size()) return "";
        ComponentName c = srEngines.get(srTry);
        if (c == null) {
            String def = Settings.Secure.getString(getContentResolver(), "voice_recognition_service");
            c = def == null ? null : ComponentName.unflattenFromString(def);
            if (c == null) return "default";
        }
        for (ResolveInfo r : srServices()) {
            if (r.serviceInfo.packageName.equals(c.getPackageName())) return String.valueOf(srLabel(r));
        }
        return c.getPackageName();
    }

    /** Moves to the next engine; returns false when none is left. */
    private boolean srNextEngine() {
        int last = srEngines.size() + (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(this) ? 1 : 0);
        if (srTry + 1 >= last) return false;
        srTry++;
        srLangIdx = 0;
        srCreate();
        main.postDelayed(this::srListen, 150);
        return true;
    }

    /** The spellings of the language to try: "ar-SA", then plain "ar". */
    private List<String> srLangs() {
        List<String> l = new ArrayList<>();
        l.add(srLang);
        int d = srLang.indexOf('-');
        if (d > 0) l.add(srLang.substring(0, d));
        return l;
    }

    private void srListen() {
        if (!srActive || recognizer == null) return;
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        // many OEM recognizers (Samsung among them) refuse a request without the calling package
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        String lang = srLangs().get(Math.min(srLangIdx, srLangs().size() - 1));
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5); // several guesses: the page follows the one that matches the text best
        // breaths and short pauses must not end the listening: long silence limits (the engines that honour them restart less often)
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 6000);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 6000);
        try {
            recognizer.startListening(i);
        } catch (Exception e) {
            main.postDelayed(this::srListen, 400);
        }
    }

    /* The recogniser beeps every time it starts and stops listening, which happens after every pause.
       Only the very first beep is heard; the system sounds are muted while reciting and restored at the end. */
    private boolean srMuted;
    private static final int[] SR_STREAMS = {AudioManager.STREAM_MUSIC, AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM};

    private void srMute(boolean on) {
        if (on == srMuted) return;
        srMuted = on;
        AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
        if (am == null) return;
        for (int st : SR_STREAMS) {
            try {
                am.adjustStreamVolume(st, on ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE, 0);
            } catch (Throwable ignored) { // e.g. Do Not Disturb forbids changing a stream
            }
        }
    }

    private void srStopNow() {
        srActive = false;
        main.removeCallbacksAndMessages(null);
        main.postDelayed(() -> { if (!srActive) srMute(false); }, 400);
        if (recognizer != null) {
            try {
                recognizer.cancel();
            } catch (Exception ignored) {
            }
        }
    }

    /** All the guesses of the recogniser as a JSON array. */
    private static String all(Bundle b) {
        ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        org.json.JSONArray a = new org.json.JSONArray();
        if (r != null) for (String x : r) if (x != null && !x.isEmpty()) a.put(x);
        return a.toString();
    }

    private static String first(Bundle b) {
        ArrayList<String> r = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return r == null || r.isEmpty() || r.get(0) == null ? "" : r.get(0);
    }

    private final class SrListener implements RecognitionListener {
        @Override public void onReadyForSpeech(Bundle params) {
            js("window.onSr&&window.onSr('ready','')");
        }
        @Override public void onBeginningOfSpeech() { }
        @Override public void onRmsChanged(float rmsdB) { }
        @Override public void onBufferReceived(byte[] buffer) { }
        @Override public void onEndOfSpeech() { }
        @Override public void onEvent(int eventType, Bundle params) { }

        @Override
        public void onPartialResults(Bundle b) {
            String t = first(b);
            if (!t.isEmpty()) {
                srHeard = true;
                js("window.onSr&&window.onSr('partials'," + org.json.JSONObject.quote(all(b)) + ")");
            }
        }

        @Override
        public void onResults(Bundle b) {
            srNetErrors = 0;
            String t = first(b);
            if (!t.isEmpty()) srHeard = true;
            js("window.onSr&&window.onSr('finals'," + org.json.JSONObject.quote(all(b)) + ")");
            if (srActive) main.postDelayed(MainActivity.this::srListen, 15); // straight away: words said in the gap would be lost
        }

        @Override
        public void onError(int code) {
            if (!srActive) return;
            // let the page show what happened (helps to find out why an engine does not work on a phone)
            js("window.onSr&&window.onSr('diag'," + org.json.JSONObject.quote(code + "|" + srEngineName() + "|" + srLangs().get(Math.min(srLangIdx, srLangs().size() - 1))) + ")");
            switch (code) {
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                    srStopNow();
                    js("window.onSr&&window.onSr('error','perm')");
                    return;
                case SpeechRecognizer.ERROR_NETWORK:
                case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                case SpeechRecognizer.ERROR_SERVER:
                    if (++srNetErrors >= 3) {
                        srStopNow();
                        js("window.onSr&&window.onSr('error','network')");
                        return;
                    }
                    break;
                case SpeechRecognizer.ERROR_CLIENT:
                case 12: // ERROR_LANGUAGE_NOT_SUPPORTED (Android 12)
                case 13: // ERROR_LANGUAGE_UNAVAILABLE
                    if (!srHeard && code != SpeechRecognizer.ERROR_CLIENT && srLangIdx + 1 < srLangs().size()) { // another spelling of the language first
                        srLangIdx++;
                        main.postDelayed(MainActivity.this::srListen, 150);
                        return;
                    }
                    if (!srHeard && code == SpeechRecognizer.ERROR_CLIENT && srClientRetry++ < 1) { // a busy or stale recogniser: rebuild the same engine once
                        srCreate();
                        srClientRetry = 1;
                        main.postDelayed(MainActivity.this::srListen, 350);
                        return;
                    }
                    // this engine cannot do the job: try the next one before giving up
                    if (!srHeard && srNextEngine()) return;
                    srStopNow();
                    js("window.onSr&&window.onSr('error'," + (code == SpeechRecognizer.ERROR_CLIENT ? "'engine'" : "'unavailable'") + ")");
                    return;
                default:
                    break; // no match / silence / busy: keep listening
            }
            if (code == SpeechRecognizer.ERROR_RECOGNIZER_BUSY && recognizer != null) {
                try { recognizer.cancel(); } catch (Exception ignored) { }
            }
            main.postDelayed(MainActivity.this::srListen, code == SpeechRecognizer.ERROR_RECOGNIZER_BUSY ? 300 : 20);
        }
    }

    @SuppressWarnings("deprecation")
    private void immersive(boolean on) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            if (on) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            } else {
                c.show(WindowInsets.Type.systemBars());
            }
        } else {
            View d = getWindow().getDecorView();
            d.setSystemUiVisibility(on ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE : 0);
        }
    }

    @Override
    protected void onDestroy() {
        srMute(false);
        srStopNow();
        if (recognizer != null) recognizer.destroy();
        downloader.shutdown();
        io.shutdownNow();
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("(window.onAndroidBack && window.onAndroidBack()) === true", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    /* ---------- serving the bundled app ---------- */
    private static String mime(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase();
        switch (ext) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": case "mjs": return "text/javascript";
            case "json": return "application/json";
            case "woff2": return "font/woff2";
            case "ttf": return "font/ttf";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "webp": return "image/webp";
            case "mp3": return "audio/mpeg";
            case "txt": return "text/plain";
            default: return "application/octet-stream";
        }
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath();
            if (path == null || path.equals("/")) path = "/index.html";
            String type = mime(path);
            Map<String, String> headers = new HashMap<>();
            if (path.startsWith("/dl/")) { // downloaded files (recitations)
                File f = downloader.resolve(path.substring(4));
                try {
                    if (f == null || !f.isFile()) throw new IOException("missing");
                    headers.put("Content-Length", String.valueOf(f.length()));
                    headers.put("Cache-Control", "max-age=31536000");
                    return new WebResourceResponse(type, null, 200, "OK", headers, new FileInputStream(f));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
                }
            }
            boolean text = type.startsWith("text/") || type.equals("application/json") || type.equals("image/svg+xml");
            try {
                InputStream in = getAssets().open("www" + path);
                return new WebResourceResponse(type, text ? "utf-8" : null, in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (HOST.equals(u.getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (Exception ignored) {
            }
            return true;
        }
    }

    /* ---------- microphone + file picker ---------- */
    private final class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean audio = false;
            for (String r : request.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
            if (!audio) {
                request.deny();
            } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                if (pendingMic != null) pendingMic.deny();
                pendingMic = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            }
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try {
                startActivityForResult(Intent.createChooser(i, getString(R.string.app_name)), REQ_FILE);
            } catch (Exception e) {
                fileCallback = null;
                return false;
            }
            return true;
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == REQ_SR) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) srStartNow();
            else js("window.onSr&&window.onSr('error','perm')");
            return;
        }
        if (code == REQ_MIC && pendingMic != null) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
                pendingMic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                pendingMic.deny();
            }
            pendingMic = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_FILE) {
            Uri[] uris = null;
            if (result == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    uris = new Uri[clip.getItemCount()];
                    for (int i = 0; i < uris.length; i++) uris[i] = clip.getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    uris = new Uri[]{data.getData()};
                }
            }
            if (fileCallback != null) fileCallback.onReceiveValue(uris);
            fileCallback = null;
        } else if (code == REQ_SAVE) {
            byte[] bytes = pendingSave;
            pendingSave = null;
            if (result == RESULT_OK && data != null && data.getData() != null && bytes != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                    if (out == null) throw new IOException("no stream");
                    out.write(bytes);
                    Toast.makeText(this, "تم الحفظ", Toast.LENGTH_SHORT).show();
                } catch (IOException e) {
                    Toast.makeText(this, "تعذّر حفظ الملف", Toast.LENGTH_SHORT).show();
                }
            }
        }
    }

    private void js(String code) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(code, null);
        });
    }

    private static String readText(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 (Android) HusoonAlHifz");
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) {
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    if (out.size() > 8 * 1024 * 1024) throw new IOException("too large");
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            c.disconnect();
        }
    }

    /** Copies downloaded audio into Music/<app>/<folder> through MediaStore (Android 10+). */
    private void exportAudio(File dir, String folder) {
        File[] files = dir.listFiles((d, n) -> n.endsWith(".mp3"));
        if (files == null) files = new File[0];
        Arrays.sort(files);
        String rel = Environment.DIRECTORY_MUSIC + "/" + getString(R.string.app_name) + "/" + folder.replaceAll("[\\\\/:*?\"<>|]", " ").trim() + "/";
        ContentResolver cr = getContentResolver();
        int done = 0;
        for (File f : files) {
            try {
                boolean exists;
                try (Cursor q = cr.query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, new String[]{MediaStore.MediaColumns._ID},
                        MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?", new String[]{rel, f.getName()}, null)) {
                    exists = q != null && q.getCount() > 0;
                }
                if (!exists) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, f.getName());
                    v.put(MediaStore.MediaColumns.MIME_TYPE, "audio/mpeg");
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, rel);
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri uri = cr.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) continue;
                    try (InputStream in = new FileInputStream(f); OutputStream out = cr.openOutputStream(uri)) {
                        if (out == null) throw new IOException("no stream");
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    v.clear();
                    v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    cr.update(uri, v, null, null);
                }
                done++;
            } catch (Exception ignored) {
                // skip this file and continue with the rest
            }
            if (done % 10 == 0) js("window.onExport&&window.onExport(" + done + "," + files.length + ",false)");
        }
        js("window.onExport&&window.onExport(" + done + "," + files.length + ",true)");
    }

    /* ---------- JavaScript bridge (window.Android) ---------- */
    private final class Bridge {
        @JavascriptInterface
        public void setReminders(String json) {
            Reminders.save(MainActivity.this, json);
            runOnUiThread(() -> {
                Reminders.scheduleAll(MainActivity.this);
                if (Build.VERSION.SDK_INT >= 33 && Reminders.count(MainActivity.this) > 0
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
                }
            });
        }

        @JavascriptInterface
        public void setDark(boolean dark) {
            runOnUiThread(() -> getWindow().setStatusBarColor(dark ? 0xFF0B2A20 : 0xFF0A4D39));
        }

        @JavascriptInterface
        public boolean fileExists(String path) {
            File f = downloader.resolve(path);
            return f != null && f.isFile() && f.length() > 0;
        }

        /** The names of the files in a folder (JSON array), without the unfinished ones. */
        @JavascriptInterface
        public String listDir(String path) {
            org.json.JSONArray a = new org.json.JSONArray();
            File d = downloader.resolve(path);
            String[] names = d == null ? null : d.list();
            if (names != null) for (String n : names) if (!n.endsWith(".part")) a.put(n);
            return a.toString();
        }

        @JavascriptInterface
        public boolean deleteFile(String path) {
            File f = downloader.resolve(path);
            return f != null && f.isFile() && f.delete();
        }

        /** Leave the app (after the user confirmed in the page). */
        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(MainActivity.this::finish);
        }

        @JavascriptInterface
        public String dirInfo(String path) {
            long[] x = Downloader.info(downloader.resolve(path));
            return "{\"n\":" + x[0] + ",\"bytes\":" + x[1] + "}";
        }

        @JavascriptInterface
        public void deleteDir(String path) {
            File f = downloader.resolve(path);
            if (f != null) Downloader.deleteTree(f);
        }

        @JavascriptInterface
        public boolean srAvailable() {
            if (SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) return true;
            if (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(MainActivity.this)) return true;
            return !srServices().isEmpty();
        }

        /** [{id, name, def}] — every installed engine, for the picker in the settings. */
        @JavascriptInterface
        public String srEngineList() {
            org.json.JSONArray out = new org.json.JSONArray();
            String def = Settings.Secure.getString(getContentResolver(), "voice_recognition_service");
            ComponentName defc = def == null ? null : ComponentName.unflattenFromString(def);
            try {
                for (ResolveInfo r : srServices()) {
                    ComponentName c = new ComponentName(r.serviceInfo.packageName, r.serviceInfo.name);
                    org.json.JSONObject o = new org.json.JSONObject();
                    o.put("id", c.flattenToString());
                    o.put("name", String.valueOf(srLabel(r)));
                    o.put("def", c.equals(defc));
                    out.put(o);
                }
                if (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(MainActivity.this)) {
                    org.json.JSONObject o = new org.json.JSONObject();
                    o.put("id", "on-device");
                    o.put("name", "on-device");
                    o.put("def", false);
                    out.put(o);
                }
            } catch (org.json.JSONException ignored) {
            }
            return out.toString();
        }

        @JavascriptInterface
        public void srStart(String lang, String engineId) {
            if (lang != null && lang.matches("[a-zA-Z-]{2,12}")) srLang = lang;
            srPinned = engineId == null || engineId.isEmpty() || "on-device".equals(engineId) ? null : ComponentName.unflattenFromString(engineId);
            runOnUiThread(MainActivity.this::srStartNow);
        }

        @JavascriptInterface
        public void srStop() {
            runOnUiThread(MainActivity.this::srStopNow);
        }

        @JavascriptInterface
        public void setImmersive(boolean on) {
            runOnUiThread(() -> immersive(on));
        }

        @JavascriptInterface
        public void httpGet(String id, String url) {
            Uri u = Uri.parse(url);
            if (!"https".equals(u.getScheme()) || !Arrays.asList(HTTP_HOSTS).contains(u.getHost())) {
                js("window.onHttp&&window.onHttp(" + org.json.JSONObject.quote(id) + ",false,'blocked')");
                return;
            }
            io.execute(() -> {
                String code;
                try {
                    code = "window.onHttp&&window.onHttp(" + org.json.JSONObject.quote(id) + ",true," + org.json.JSONObject.quote(readText(url)) + ")";
                } catch (Exception e) {
                    code = "window.onHttp&&window.onHttp(" + org.json.JSONObject.quote(id) + ",false," + org.json.JSONObject.quote(String.valueOf(e.getMessage())) + ")";
                }
                js(code);
            });
        }

        @JavascriptInterface
        public boolean exportDir(String path, String folder) {
            if (Build.VERSION.SDK_INT < 29) return false;
            File dir = downloader.resolve(path);
            if (dir == null || !dir.isDirectory()) return false;
            io.execute(() -> exportAudio(dir, folder == null ? "tilawa" : folder));
            return true;
        }

        @JavascriptInterface
        public void dlStart(String jobId, String json) {
            downloader.start(jobId, json);
        }

        @JavascriptInterface
        public void dlCancel(String jobId) {
            downloader.cancel(jobId);
        }

        /** "wifi" (an unmetered connection), "cell" (mobile data or any metered network) or "none". */
        @JavascriptInterface
        public String netType() {
            try {
                ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
                Network n = cm == null ? null : cm.getActiveNetwork();
                NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
                if (c == null || !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return "none";
                boolean fast = c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET);
                return fast && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) ? "wifi" : "cell";
            } catch (Throwable e) {
                return "wifi";
            }
        }

        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void saveFile(String name, String mimeType, String base64) {
            final byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return;
            }
            runOnUiThread(() -> {
                pendingSave = bytes;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(mimeType == null || mimeType.isEmpty() ? "application/octet-stream" : mimeType);
                i.putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, REQ_SAVE);
                } catch (Exception e) {
                    pendingSave = null;
                    Toast.makeText(MainActivity.this, "لا يوجد تطبيق لحفظ الملفات", Toast.LENGTH_SHORT).show();
                }
            });
        }
    }
}
