package id.ekoffice.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.DownloadListener;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Jendela tunggal: halaman ekoffice yang ikut di dalam aplikasi, ditampilkan lewat WebView. */
public class Utama extends Activity {
    /** Alamat ini disediakan Google untuk halaman di dalam aplikasi dan tidak pernah dibuka lewat internet. */
    static final String HOST = "appassets.androidplatform.net";
    static final String AWAL = "https://" + HOST + "/office/index.html";
    private static final int PILIH = 7;
    static final int CLOUD = 8, BUAT = 9;
    private static final int KAMERA = 11;

    WebView web;
    Jembatan jembatan;
    private ValueCallback<Uri[]> pilih;
    private PermissionRequest minta;
    private Laman laman;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        jembatan = new Jembatan(this);
        jembatan.terima(getIntent());
        pasang();
    }

    private void pasang() {
        web = new WebView(this);
        web.setBackgroundColor(0xFF14432F);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(jembatan, "EkoHP");
        web.setWebViewClient(new Klien());
        web.setWebChromeClient(new Krom());
        web.setDownloadListener(unduhan());
        setContentView(web);
        web.loadUrl(AWAL);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (jembatan.terima(i)) js("window.dispatchEvent(new Event('eko-masuk'))");
    }

    DownloadListener unduhan() {
        return new DownloadListener() {
            @Override public void onDownloadStart(String u, String agen, String sikap, String tipe, long besar) { if (u.startsWith("https://")) luar(Uri.parse(u)); }
        };
    }

    WebChromeClient krom() { return new Krom(); }

    /** Buka tautan dengan aplikasi lain. */
    void luar(Uri u) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); }
        catch (ActivityNotFoundException e) { pesan("Tidak ada aplikasi untuk membuka tautan ini."); }
    }

    void laman(String alamat, String judul) {
        if (isFinishing() || laman != null && laman.isShowing()) return;
        laman = new Laman(this, alamat, judul);
        laman.show();
    }

    void js(final String kode) {
        runOnUiThread(new Runnable() {
            @Override public void run() { if (web != null) web.evaluateJavascript(kode, null); }
        });
    }

    void pesan(final String t) {
        runOnUiThread(new Runnable() {
            @Override public void run() { Toast.makeText(Utama.this, t, Toast.LENGTH_LONG).show(); }
        });
    }

    /** Tombol kembali: halaman menutup menu, dialog, atau jendela dulu. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.__kembali&&window.__kembali())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
        });
    }

    /** Kembali ke aplikasi, mungkin setelah memberi izin atau setelah file di HP diubah aplikasi lain. */
    @Override
    protected void onResume() {
        super.onResume();
        js("window.dispatchEvent(new Event('eko-izin'))");
    }

    @Override
    protected void onDestroy() {
        jembatan.tutup();
        if (laman != null && laman.isShowing()) laman.dismiss();
        if (web != null) { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int kode, int hasil, Intent d) {
        if (kode == BUAT) { jembatan.dibuat(hasil == RESULT_OK && d != null ? d.getData() : null); return; }
        if (kode != CLOUD && (kode != PILIH || pilih == null)) return;
        List<Uri> l = new ArrayList<Uri>();
        if (hasil == RESULT_OK && d != null) {
            ClipData c = d.getClipData();
            if (c != null) for (int i = 0; i < c.getItemCount(); i++) l.add(c.getItemAt(i).getUri());
            else if (d.getData() != null) l.add(d.getData());
        }
        if (kode == CLOUD) { if (jembatan.tambah(l)) js("window.dispatchEvent(new Event('eko-masuk'))"); return; }
        pilih.onReceiveValue(l.isEmpty() ? null : l.toArray(new Uri[0]));
        pilih = null;
    }

    @Override
    public void onRequestPermissionsResult(int kode, String[] izin, int[] hasil) {
        if (kode != KAMERA || minta == null) return;
        PermissionRequest r = minta;
        minta = null;
        if (hasil.length > 0 && hasil[0] == PackageManager.PERMISSION_GRANTED) r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else r.deny();
    }

    private class Krom extends WebChromeClient {
        /** Kamera untuk Pindai. Hanya untuk halaman ekoffice sendiri, dan tanpa mikrofon. */
        @Override
        public void onPermissionRequest(final PermissionRequest r) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    boolean video = false;
                    for (String s : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(s)) video = true;
                    Uri u = r.getOrigin();
                    if (!video || u == null || !"https".equals(u.getScheme()) || !HOST.equals(u.getHost())) { r.deny(); return; }
                    if (Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); return; }
                    if (minta != null) minta.deny();
                    minta = r;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, KAMERA);
                }
            });
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest r) { if (minta == r) minta = null; }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (pilih != null) pilih.onReceiveValue(null);
            pilih = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            List<String> tipe = new ArrayList<String>();
            boolean semua = true;
            for (String a : p.getAcceptTypes()) for (String x : a.split(",")) {
                x = x.trim();
                if (x.isEmpty()) continue;
                if (x.indexOf('/') > 0) tipe.add(x); else semua = false; // ekstensi saja: banyak aplikasi tidak mengenalinya, jadi tampilkan semua file
            }
            if (semua && !tipe.isEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, tipe.toArray(new String[0]));
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try { startActivityForResult(Intent.createChooser(i, "Pilih file"), PILIH); }
            catch (ActivityNotFoundException e) { pilih = null; pesan("Tidak ada aplikasi pengelola file di HP ini."); return false; }
            return true;
        }
    }

    private class Klien extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) {
                // EkoHP terlihat dari semua bingkai, jadi situs lain tidak boleh dimuat sebagai bingkai di sini
                String t = r.getRequestHeaders().get("Accept");
                return !r.isForMainFrame() && t != null && t.contains("text/html") ? tidakAda() : null;
            }
            String p = u.getPath();
            if (p == null || !p.startsWith("/office/") || p.contains("..")) return tidakAda();
            p = p.substring(8);
            try {
                if (p.startsWith("hp-baca/")) return jawab("application/octet-stream", jembatan.baca(p.substring(8)), 200, "OK");
                if (p.isEmpty()) p = "index.html";
                InputStream i;
                try { i = getAssets().open("www/" + p); } catch (IOException e) { i = jembatan.editor.buka(p); }
                return jawab(jenis(p), i, 200, "OK");
            } catch (IOException e) { return tidakAda(); }
            catch (SecurityException e) { return tidakAda(); }
        }

        // tanpa @Override: baru ada sejak Android 7, sedangkan android.jar yang dipakai versi 6
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String s = u.getScheme();
            if (HOST.equals(u.getHost()) || "about".equals(s) || "blob".equals(s) || "data".equals(s)) return false;
            if ("http".equals(s) || "https".equals(s) || "mailto".equals(s) || "tel".equals(s)) luar(u);
            return true;
        }

        // Mesin halaman bisa dimatikan Android saat memori habis; muat ulang, isi terakhir sudah tersimpan otomatis
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            ((ViewGroup) v.getParent()).removeView(v);
            v.destroy();
            web = null;
            pesan("Memori HP penuh, ekoffice dimuat ulang.");
            pasang();
            return true;
        }
    }

    private static WebResourceResponse tidakAda() {
        return jawab("text/plain", new ByteArrayInputStream(new byte[0]), 404, "Not Found");
    }

    private static WebResourceResponse jawab(String tipe, InputStream i, int kode, String arti) {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        h.put("X-Content-Type-Options", "nosniff");
        boolean teks = tipe.startsWith("text/") || tipe.endsWith("json") || tipe.endsWith("xml");
        return new WebResourceResponse(tipe, teks ? "utf-8" : null, kode, arti, h, i);
    }

    static String jenis(String p) {
        String x = p.substring(p.lastIndexOf('.') + 1).toLowerCase();
        String t = JENIS.get(x);
        return t == null ? "application/octet-stream" : t;
    }

    private static final Map<String, String> JENIS;
    static {
        String[] l = {"html", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css", "json", "application/json", "webmanifest", "application/manifest+json", "txt", "text/plain", "svg", "image/svg+xml", "png", "image/png", "jpg", "image/jpeg", "jpeg", "image/jpeg", "gif", "image/gif", "webp", "image/webp", "ico", "image/x-icon", "woff2", "font/woff2", "woff", "font/woff", "ttf", "font/ttf", "otf", "font/otf", "wasm", "application/wasm", "pdf", "application/pdf",
            "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "epub", "application/epub+zip"};
        Map<String, String> m = new HashMap<String, String>();
        for (int i = 0; i < l.length; i += 2) m.put(l[i], l[i + 1]);
        JENIS = Collections.unmodifiableMap(m);
    }

    static boolean android10() { return Build.VERSION.SDK_INT >= 29; }
}
