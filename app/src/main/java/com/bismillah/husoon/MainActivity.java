package com.bismillah.husoon;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.os.Environment;
import android.provider.MediaStore;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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
    private static final int REQ_FILE = 1, REQ_SAVE = 2, REQ_MIC = 3, REQ_NOTIF = 4;

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingMic;
    private byte[] pendingSave;
    private Downloader downloader;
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
        s.setTextZoom(100);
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
    protected void onDestroy() {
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
