package app.frameshelf.player;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.frameshelf.local";
    private static final int PICK_VIDEO = 41;
    private static final int EXPORT_BACKUP = 42;
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingBackup;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new BackupBridge(), "FrameShelfAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocal(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!isLocal(uri)) return null;
                String path = uri.getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                if (!path.matches("/(index\\.html|app\\.mjs|library\\.mjs|discovery\\.mjs|media-store\\.mjs|style\\.css|manifest\\.webmanifest|sw\\.js|assets/[a-zA-Z0-9._-]+|media/[a-zA-Z0-9._-]+)")) return missing();
                try {
                    String name = path.substring(1);
                    InputStream input = getAssets().open(name);
                    String mime = mime(name);
                    String range = null;
                    for (Map.Entry<String,String> header : request.getRequestHeaders().entrySet()) {
                        if ("Range".equalsIgnoreCase(header.getKey())) range = header.getValue();
                    }
                    if (name.endsWith(".mp4") && range != null && range.matches("bytes=[0-9]+-[0-9]*")) {
                        byte[] bytes = readAll(input);
                        String[] parts = range.substring(6).split("-", -1);
                        int start = Integer.parseInt(parts[0]);
                        int end = parts[1].isEmpty() ? bytes.length - 1 : Math.min(Integer.parseInt(parts[1]), bytes.length - 1);
                        if (start >= bytes.length || end < start) return missing();
                        Map<String,String> headers = new HashMap<>();
                        headers.put("Content-Range", "bytes " + start + "-" + end + "/" + bytes.length);
                        headers.put("Content-Length", String.valueOf(end - start + 1));
                        headers.put("Accept-Ranges", "bytes");
                        return new WebResourceResponse(mime, null, 206, "Partial Content", headers, new ByteArrayInputStream(bytes, start, end-start+1));
                    }
                    return new WebResourceResponse(mime, mime.startsWith("text/") || name.endsWith(".webmanifest") ? "UTF-8" : null, input);
                } catch (IOException | NumberFormatException error) { return missing(); }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                boolean json = false;
                for (String type : params.getAcceptTypes()) if (type.contains("json")) json = true;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(json ? "*/*" : "video/*");
                try { startActivityForResult(intent, PICK_VIDEO); return true; }
                catch (Exception error) { fileCallback = null; callback.onReceiveValue(null); return false; }
            }
        });
        web.loadUrl("https://" + HOST + "/");
    }
    private static boolean isLocal(Uri uri) { return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()); }
    public final class BackupBridge {
        @JavascriptInterface public void exportBackup(String json) {
            if (json == null || json.length() > 5_000_000) return;
            runOnUiThread(() -> {
                pendingBackup = json;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, "frameshelf-backup.json");
                try { startActivityForResult(intent, EXPORT_BACKUP); }
                catch (Exception error) { pendingBackup = null; }
            });
        }
    }
    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }
    private static String mime(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".mjs") || name.endsWith(".js")) return "text/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".ico")) return "image/vnd.microsoft.icon";
        if (name.endsWith(".mp4")) return "video/mp4";
        return "application/manifest+json";
    }
    private static byte[] readAll(InputStream input) throws IOException {
        try (InputStream stream = input; java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192]; int n;
            while ((n = stream.read(buffer)) != -1) out.write(buffer, 0, n);
            return out.toByteArray();
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_VIDEO && fileCallback != null) {
            fileCallback.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
            fileCallback = null;
        }
        if (request == EXPORT_BACKUP) {
            if (result == RESULT_OK && data != null && data.getData() != null && pendingBackup != null) {
                try (OutputStream stream = getContentResolver().openOutputStream(data.getData())) {
                    if (stream != null) stream.write(pendingBackup.getBytes(StandardCharsets.UTF_8));
                } catch (IOException error) {
                    android.widget.Toast.makeText(this, "Could not save backup", android.widget.Toast.LENGTH_LONG).show();
                }
            }
            pendingBackup = null;
        }
    }
    @Override public void onBackPressed() {
        web.evaluateJavascript("(() => { const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; } return false; })()", result -> {
            if (!"true".equals(result)) MainActivity.super.onBackPressed();
        });
    }
}
