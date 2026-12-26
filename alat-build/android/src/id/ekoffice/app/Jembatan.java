package id.ekoffice.app;

import android.Manifest;
import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Parcelable;
import android.os.Process;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.SSLException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Fungsi Android yang boleh dipanggil halaman lewat window.EkoHP. Pasangannya di assets/js/hp.js. */
public class Jembatan {
    private final Utama a;
    private final ExecutorService kerja = Executors.newCachedThreadPool();
    private final List<JSONObject> antre = new ArrayList<JSONObject>();
    private final Map<String, Uri> masuk = new ConcurrentHashMap<String, Uri>();
    private final Map<String, Uri> hasil = new ConcurrentHashMap<String, Uri>();
    private final Map<Integer, HttpURLConnection> sambungan = new ConcurrentHashMap<Integer, HttpURLConnection>();
    private WebView cetakan; // disimpan supaya tidak dibuang sebelum selesai dicetak

    final Editor editor;

    Jembatan(Utama a) {
        this.a = a;
        editor = new Editor(a);
        Pembaruan.rapikan(a);
        File[] sisa = a.getCacheDir().listFiles();
        if (sisa != null) for (File f : sisa) if (f.getName().startsWith("eko-")) f.delete();
    }

    void tutup() { kerja.shutdown(); }

    /* ---------- file dan tautan yang datang dari aplikasi lain ---------- */

    /** true bila ada yang masuk antrean. */
    boolean terima(Intent i) {
        // dibuka lagi dari daftar aplikasi terakhir: isinya sudah pernah diproses
        if (i == null || i.getAction() == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        String aksi = i.getAction();
        List<Uri> l = new ArrayList<Uri>();
        if (Intent.ACTION_VIEW.equals(aksi) || Intent.ACTION_EDIT.equals(aksi)) {
            Uri u = i.getData();
            if (u != null && "ekoffice".equals(u.getScheme())) return tautan(u);
            if (u != null) l.add(u);
        } else if (Intent.ACTION_SEND.equals(aksi)) {
            Parcelable p = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (p instanceof Uri) l.add((Uri) p);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(aksi)) {
            ArrayList<Parcelable> p = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (p != null) for (Parcelable x : p) if (x instanceof Uri) l.add((Uri) x);
        }
        boolean ada = false;
        for (Uri u : l) {
            if (!ContentResolver.SCHEME_CONTENT.equals(u.getScheme())) { a.pesan("File ini tidak bisa dibaca. Buka lewat aplikasi pengelola file."); continue; }
            boolean tulis = a.checkUriPermission(u, Process.myPid(), Process.myUid(), Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED;
            try { a.getContentResolver().takePersistableUriPermission(u, i.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION)); } catch (RuntimeException e) { /* izin hanya berlaku selama aplikasi terbuka */ }
            String kunci = UUID.randomUUID().toString();
            masuk.put(kunci, u);
            tambah("key", kunci, "uri", u.toString(), "name", nama(u, i.getType()), "write", tulis);
            ada = true;
        }
        return ada;
    }

    /* ---------- personalisasi: nama dan ikon pilihan pengguna ---------- */

    private static Bitmap gambar(String data) {
        try { byte[] b = Base64.decode(data.substring(data.indexOf(',') + 1), Base64.DEFAULT); return BitmapFactory.decodeByteArray(b, 0, b.length); }
        catch (RuntimeException e) { return null; }
    }

    /** Nama dan ikon di daftar aplikasi terakhir, dan warna bilah status. */
    @JavascriptInterface
    public void tanda(final String nama, String ikon, String warna) {
        final Bitmap b = ikon == null || ikon.isEmpty() ? null : gambar(ikon);
        int w; try { w = Color.parseColor(warna); } catch (RuntimeException e) { w = 0xFF14432F; }
        final int c = w | 0xFF000000;
        a.runOnUiThread(new Runnable() { @Override public void run() {
            a.setTaskDescription(new ActivityManager.TaskDescription(nama, b, c));
            a.getWindow().setStatusBarColor(c);
        } });
    }

    /** Pintasan di layar utama dengan nama dan ikon sendiri. Hasilnya kosong bila permintaan ditampilkan, atau alasan bila tidak bisa. */
    @JavascriptInterface
    public String pintasan(String nama, String ikon) {
        if (Build.VERSION.SDK_INT < 26) return "Pintasan dengan ikon sendiri butuh Android 8 ke atas.";
        try {
            ShortcutManager m = a.getSystemService(ShortcutManager.class);
            if (m == null || !m.isRequestPinShortcutSupported()) return "Layar utama HP ini tidak menerima pintasan dari aplikasi.";
            Bitmap b = gambar(ikon);
            if (b == null) return "Ikon ini tidak bisa dipakai.";
            // createWithAdaptiveBitmap baru ada di Android 8, belum dikenal platform 23
            Icon i = (Icon) Icon.class.getMethod("createWithAdaptiveBitmap", Bitmap.class).invoke(null, b);
            Intent buka = new Intent(Intent.ACTION_MAIN).setClass(a, Utama.class).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            ShortcutInfo s = new ShortcutInfo.Builder(a, "eko-" + System.currentTimeMillis()).setShortLabel(nama).setLongLabel(nama).setIcon(i).setIntent(buka).build();
            return m.requestPinShortcut(s, null) ? "" : "Layar utama HP ini menolak pintasan.";
        } catch (Exception e) { return "Pintasan belum bisa dibuat di HP ini."; }
    }

    /* ---------- pemilih file Android, termasuk Google Drive dan cloud lain ---------- */

    private static final String OOXML = "application/vnd.openxmlformats-officedocument.";
    private int buatId;
    private String buatT;

    @JavascriptInterface
    public void pilih() {
        // tanpa CATEGORY_OPENABLE supaya Google Dokumen dan Spreadsheet juga bisa dipilih
        mulaiPilih(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), Utama.CLOUD);
    }

    private boolean mulaiPilih(Intent i, int kode) {
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try { a.startActivityForResult(i, kode); return true; }
        catch (ActivityNotFoundException e) { a.pesan("Pemilih file tidak ada di HP ini."); return false; }
    }

    private boolean pegang(Uri u) {
        try { a.getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); return true; }
        catch (RuntimeException e) { /* mungkin hanya boleh dibaca */ }
        try { a.getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (RuntimeException e) { /* izin hanya selama aplikasi terbuka */ }
        return false;
    }

    private int tanda(Uri u) {
        try {
            Cursor c = a.getContentResolver().query(u, new String[]{DocumentsContract.Document.COLUMN_FLAGS}, null, null, null);
            if (c != null) try { if (c.moveToFirst()) return c.getInt(0); } finally { c.close(); }
        } catch (RuntimeException e) { /* penyedia tidak memberi keterangan */ }
        return 0;
    }

    /** File Google Dokumen dan sejenisnya tidak punya isi sendiri; diambil sebagai file Office atau PDF. */
    private String bentuk(Uri u) {
        if ((tanda(u) & 512) == 0) return null; // Document.FLAG_VIRTUAL_DOCUMENT, Android 7
        String[] l = a.getContentResolver().getStreamTypes(u, "*/*");
        if (l == null) return null;
        for (String t : l) if (t.startsWith(OOXML)) return t;
        for (String t : l) if ("application/pdf".equals(t)) return t;
        return null;
    }

    boolean tambah(List<Uri> l) {
        for (Uri u : l) {
            boolean tetap = pegang(u), maya = (tanda(u) & 512) != 0, tulis = !maya && (tanda(u) & DocumentsContract.Document.FLAG_SUPPORTS_WRITE) != 0;
            String t = maya ? bentuk(u) : null, n = nama(u, t), kunci = UUID.randomUUID().toString();
            if (maya && t == null) { a.pesan("\"" + n + "\" tidak bisa dibuka di ekoffice."); continue; }
            if (maya) { String x = t.endsWith("wordprocessingml.document") ? ".docx" : t.endsWith("spreadsheetml.sheet") ? ".xlsx" : t.endsWith("presentationml.presentation") ? ".pptx" : ".pdf"; if (!n.toLowerCase().endsWith(x)) n += x; }
            masuk.put(kunci, u);
            tambah("key", kunci, "uri", u.toString(), "name", n, "write", tulis, "keep", tetap && tulis);
        }
        synchronized (antre) { return !antre.isEmpty(); }
    }

    @JavascriptInterface
    public void buat(final int id, final String t, final String nama) {
        final String n = bersih(nama);
        a.runOnUiThread(new Runnable() {
            @Override public void run() {
                if (buatT != null) { balas(id, false, "Selesaikan penyimpanan sebelumnya dulu."); titipan(t).delete(); return; }
                buatId = id; buatT = t;
                if (!mulaiPilih(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(tipe(n, null)).putExtra(Intent.EXTRA_TITLE, n), Utama.BUAT)) dibuat(null);
            }
        });
    }

    void dibuat(final Uri u) {
        final String t = buatT;
        buatT = null;
        if (t == null) return;
        if (u == null) { titipan(t).delete(); balas(buatId, true, ""); return; }
        pegang(u);
        masuk.put(UUID.randomUUID().toString(), u);
        tugas(buatId, t, new Tugas() {
            @Override public String jalan(File f) throws Exception {
                salin(f, a.getContentResolver().openOutputStream(u, "w"));
                return new JSONObject().put("uri", u.toString()).put("name", nama(u, null)).toString();
            }
        });
    }

    /** Kunci untuk membaca lagi file yang pernah diizinkan, atau "" bila izinnya sudah tidak ada. */
    @JavascriptInterface
    public String kunci(String uri) {
        Uri u = Uri.parse(uri);
        for (Map.Entry<String, Uri> e : masuk.entrySet()) if (e.getValue().equals(u)) return e.getKey();
        if (!boleh(u)) return "";
        String k = UUID.randomUUID().toString();
        masuk.put(k, u);
        return k;
    }

    private boolean boleh(Uri u) {
        if ("file".equals(u.getScheme())) return berkas(u.getPath()) != null;
        if (masuk.containsValue(u)) return true;
        for (UriPermission p : a.getContentResolver().getPersistedUriPermissions()) if (p.isWritePermission() && p.getUri().equals(u)) return true;
        return false;
    }

    /* ---------- folder asli di HP ---------- */

    /** Android 11 ke atas: izin "akses semua file" di pengaturan. Sebelumnya: izin penyimpanan biasa. */
    private boolean izin() {
        if (Build.VERSION.SDK_INT >= 30) {
            try { return (Boolean) Environment.class.getMethod("isExternalStorageManager").invoke(null); } catch (ReflectiveOperationException e) { return false; }
        }
        return a.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    /** Hasilnya true bila folder HP sudah boleh dibuka. tanya: tampilkan layar izin Android. */
    @JavascriptInterface
    public boolean izinFolder(boolean tanya) {
        if (izin()) return true;
        if (tanya) a.runOnUiThread(new Runnable() {
            @Override public void run() {
                if (Build.VERSION.SDK_INT < 30) { a.requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE, Manifest.permission.READ_EXTERNAL_STORAGE}, 10); return; }
                try { a.startActivity(new Intent("android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION", Uri.parse("package:" + a.getPackageName()))); }
                catch (ActivityNotFoundException e) { a.startActivity(new Intent("android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION")); }
            }
        });
        return false;
    }

    /** Penyimpanan HP dan kartu SD. */
    private List<File> simpanan() {
        List<File> l = new ArrayList<File>();
        l.add(Environment.getExternalStorageDirectory());
        for (File f : a.getExternalFilesDirs(null)) {
            if (f == null) continue;
            int i = f.getPath().indexOf("/Android/");
            if (i > 0 && !l.contains(new File(f.getPath().substring(0, i)))) l.add(new File(f.getPath().substring(0, i)));
        }
        return l;
    }

    /** File di penyimpanan bersama yang boleh disentuh, atau null. Data milik aplikasi lain tidak termasuk. */
    private File berkas(String path) {
        if (path == null || !izin()) return null;
        try {
            File f = new File(path).getCanonicalFile();
            for (File r : simpanan()) {
                String d = r.getCanonicalPath(), p = f.getPath();
                if (p.equals(d)) return f;
                if (p.startsWith(d + "/")) return p.startsWith(d + "/Android/data") || p.startsWith(d + "/Android/obb") ? null : f;
            }
        } catch (IOException e) { /* alamat tidak sah */ }
        return null;
    }

    private File perlu(String path) throws IOException {
        if (!izin()) throw new IOException("Izin membuka folder HP belum diberikan.");
        File f = berkas(path);
        if (f == null || !f.exists()) throw new IOException("File atau folder ini sudah tidak ada.");
        return f;
    }

    private static JSONObject ket(File f, String nama, String ikon) throws JSONException {
        return new JSONObject().put("name", nama).put("path", f.getPath()).put("icon", ikon).put("kind", f.isDirectory() ? "folder" : "file").put("size", f.isDirectory() ? 0 : f.length()).put("updated", f.lastModified() / 1000);
    }

    private JSONArray akar() throws JSONException {
        JSONArray l = new JSONArray();
        if (!izin()) return l;
        File u = Environment.getExternalStorageDirectory();
        String[][] biasa = {{Environment.DIRECTORY_DOWNLOADS, "Unduhan", "download"}, {Environment.DIRECTORY_DOCUMENTS, "Dokumen", "file-text"}, {"Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Documents", "WhatsApp", "message-circle"}, {"Android/media/com.whatsapp.w4b/WhatsApp Business/Media/WhatsApp Business Documents", "WhatsApp Business", "message-circle"}, {"WhatsApp/Media/WhatsApp Documents", "WhatsApp (lama)", "message-circle"}};
        for (String[] x : biasa) { File f = new File(u, x[0]); if (f.isDirectory()) l.put(ket(f, x[1], x[2])); }
        int i = 0;
        for (File f : simpanan()) l.put(ket(f, i == 0 ? "Penyimpanan HP" : i == 1 ? "Kartu SD" : "Kartu SD " + i, "hard-drive").put("no", i++));
        return l;
    }

    /** apa: akar, isi, buat, nama, atau hapus. */
    @JavascriptInterface
    public void folder(final int id, final String apa, final String path, final String nama) {
        kerja.execute(new Runnable() {
            @Override public void run() {
                try {
                    if ("akar".equals(apa)) { balas(id, true, akar().toString()); return; }
                    File f = perlu(path);
                    if ("isi".equals(apa)) {
                        File[] l = f.listFiles();
                        if (l == null) throw new IOException("Android tidak mengizinkan folder ini dibuka.");
                        JSONArray o = new JSONArray();
                        for (File x : l) o.put(ket(x, x.getName(), null));
                        balas(id, true, o.toString());
                        return;
                    }
                    if ("buat".equals(apa)) { if (!new File(f, bersih(nama)).mkdir()) throw new IOException("Folder tidak bisa dibuat di sini."); }
                    else {
                        for (File r : simpanan()) if (r.getCanonicalFile().equals(f)) throw new IOException("Folder utama tidak bisa diubah.");
                        if ("nama".equals(apa)) {
                            File k = new File(f.getParentFile(), bersih(nama));
                            if (k.exists() && !k.getName().equalsIgnoreCase(f.getName())) throw new IOException("Nama itu sudah dipakai.");
                            if (!f.renameTo(k)) throw new IOException("Nama tidak bisa diganti.");
                            daftarkan(f, k);
                        } else if ("hapus".equals(apa)) { if (!f.delete()) throw new IOException("Tidak bisa dihapus."); daftarkan(f); }
                        else throw new IOException("Tidak dikenal.");
                    }
                    balas(id, true, "");
                } catch (Exception e) { balas(id, false, e.getMessage()); }
            }
        });
    }

    /** Kabari Android supaya aplikasi lain melihat perubahan yang sama. */
    private void daftarkan(File... l) {
        String[] p = new String[l.length];
        for (int i = 0; i < l.length; i++) p[i] = l[i].getPath();
        android.media.MediaScannerConnection.scanFile(a, p, null, null);
    }

    @JavascriptInterface
    public void tulisBaru(int id, String t, final String path, final String nama) {
        tugas(id, t, new Tugas() {
            @Override public String jalan(File f) throws Exception {
                File k = new File(perlu(path), bersih(nama));
                if (!k.createNewFile()) throw new IOException("Nama itu sudah dipakai.");
                try { salin(f, new FileOutputStream(k)); } catch (IOException e) { k.delete(); throw e; }
                daftarkan(k);
                return "";
            }
        });
    }

    private boolean tautan(Uri u) {
        String b = u.getQueryParameter("b"); // kode kerja bersama
        if (b != null) {
            if (!b.matches("[A-Z2-9]{12}")) return false;
            tambah("bersama", b);
            return true;
        }
        String k = u.getQueryParameter("k"), srv = u.getQueryParameter("u");
        if (k == null || !k.matches("[A-Z2-9]{12}") || srv == null || !srv.matches("https?://[^\\s#]+")) return false;
        tambah("code", k, "srv", srv);
        return true;
    }

    /** Alamat HP di jaringan WiFi, supaya perangkat lain bisa tersambung langsung. */
    @JavascriptInterface
    public String ip() {
        try {
            String lain = null;
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress i : Collections.list(n.getInetAddresses())) {
                    if (!(i instanceof Inet4Address) || !i.isSiteLocalAddress()) continue;
                    if (n.getName().matches("(wlan|swlan|ap|eth).*")) return i.getHostAddress();
                    lain = i.getHostAddress();
                }
            }
            return lain;
        } catch (IOException e) { return null; }
    }

    private void tambah(Object... p) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i < p.length; i += 2) o.put((String) p[i], p[i + 1]); } catch (JSONException e) { throw new IllegalStateException(e); }
        synchronized (antre) { antre.add(o); }
    }

    /** Akhiran untuk jenis ebook yang belum dikenal Android lama. */
    private static String buku(String t) {
        if (t.equals("application/x-mobipocket-ebook")) return "mobi";
        if (t.equals("application/vnd.amazon.ebook")) return "azw";
        if (t.equals("application/vnd.amazon.mobi8-ebook") || t.equals("application/x-mobi8-ebook")) return "azw3";
        if (t.equals("application/vnd.comicbook+zip") || t.equals("application/x-cbz")) return "cbz";
        if (t.equals("application/vnd.comicbook-rar") || t.equals("application/x-cbr")) return "cbr";
        return t.contains("djvu") ? "djvu" : t.equals("application/epub+zip") ? "epub" : null;
    }
    private String nama(Uri u, String tipe) {
        String n = null;
        ContentResolver r = a.getContentResolver();
        try {
            Cursor c = r.query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null);
            if (c != null) try { if (c.moveToFirst()) n = c.getString(0); } finally { c.close(); }
        } catch (RuntimeException e) { /* penyedia file tidak memberi nama */ }
        if (n == null || n.isEmpty()) n = u.getLastPathSegment();
        if (n == null || n.isEmpty()) n = "File";
        n = n.substring(n.lastIndexOf('/') + 1);
        if (n.lastIndexOf('.') <= 0) {
            String t = tipe != null && tipe.indexOf('*') < 0 ? tipe : r.getType(u), x = t == null ? null : buku(t);
            if (x == null && t != null) x = MimeTypeMap.getSingleton().getExtensionFromMimeType(t);
            if (x != null) n += "." + x;
        }
        return n;
    }

    InputStream baca(String kunci) throws IOException {
        if (kunci.startsWith("t-")) return new FileInputStream(titipan(kunci.substring(2)));
        Uri u = masuk.get(kunci);
        String t = u == null ? null : bentuk(u);
        if (t != null) return a.getContentResolver().openTypedAssetFileDescriptor(u, t, null).createInputStream();
        InputStream i = u == null ? null : a.getContentResolver().openInputStream(u);
        if (i == null) throw new FileNotFoundException(kunci);
        return i;
    }

    @JavascriptInterface
    public String masuk() {
        synchronized (antre) { String s = new JSONArray(antre).toString(); antre.clear(); return s; }
    }

    /* ---------- mengirim isi file dari halaman ke Android ---------- */

    private File titipan(String t) {
        if (t == null || !t.matches("[0-9a-f-]{36}")) throw new IllegalArgumentException("titipan");
        return new File(a.getCacheDir(), "eko-" + t);
    }

    @JavascriptInterface
    public String mulai() throws IOException {
        String t = UUID.randomUUID().toString();
        new FileOutputStream(titipan(t)).close();
        return t;
    }

    @JavascriptInterface
    public boolean isi(String t, String b64) {
        try {
            FileOutputStream o = new FileOutputStream(titipan(t), true);
            try { o.write(Base64.decode(b64, Base64.DEFAULT)); } finally { o.close(); }
            return true;
        } catch (IOException e) { return false; }
    }

    @JavascriptInterface
    public void batal(String t) { titipan(t).delete(); }

    private interface Tugas { String jalan(File f) throws Exception; }

    /** Jalankan di latar, lalu kabari halaman. Titipan dihapus sesudahnya. */
    private void tugas(final int id, final String t, final Tugas k) {
        final File f = titipan(t);
        kerja.execute(new Runnable() {
            @Override public void run() {
                try { balas(id, true, k.jalan(f)); }
                catch (Exception e) { balas(id, false, e.getMessage() == null ? e.toString() : e.getMessage()); }
                finally { f.delete(); }
            }
        });
    }

    void balas(int id, boolean ok, String isi) { a.js("window.__eko(" + id + "," + ok + "," + JSONObject.quote(isi) + ")"); }

    private static void salin(InputStream i, OutputStream o) throws IOException {
        byte[] b = new byte[65536];
        int n;
        while ((n = i.read(b)) > 0) o.write(b, 0, n);
    }

    private static void salin(File f, OutputStream o) throws IOException {
        if (o == null) throw new IOException("File tujuan tidak bisa dibuka.");
        try {
            FileInputStream i = new FileInputStream(f);
            try { salin(i, o); } finally { i.close(); }
        } finally { o.close(); }
    }

    /** Tulis kembali ke file asli yang tadi dibuka. Hanya untuk file yang memang diberikan ke ekoffice. */
    @JavascriptInterface
    public void timpa(int id, String t, final String uri) {
        tugas(id, t, new Tugas() {
            @Override public String jalan(File f) throws Exception {
                Uri u = Uri.parse(uri);
                if (!boleh(u)) throw new IOException("Buka lagi file ini dari aplikasi asalnya.");
                OutputStream o;
                try { o = a.getContentResolver().openOutputStream(u, "rwt"); } catch (FileNotFoundException e) { o = a.getContentResolver().openOutputStream(u, "wt"); }
                salin(f, o);
                return "";
            }
        });
    }

    private static String bersih(String n) {
        n = n == null ? "" : n.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]+", " ").trim();
        return n.isEmpty() || n.startsWith(".") ? "file" + n : n;
    }

    private static String tipe(String nama, String t) {
        String x = Utama.jenis(nama);
        return !"application/octet-stream".equals(x) ? x : t == null || t.isEmpty() ? x : t.split(";")[0];
    }

    @JavascriptInterface
    public void unduh(final int id, final String t, final String nama, final String jenis) {
        if (!Utama.android10() && a.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            a.runOnUiThread(new Runnable() { @Override public void run() { a.requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 9); } });
            titipan(t).delete();
            balas(id, false, "Izinkan akses penyimpanan, lalu unduh sekali lagi.");
            return;
        }
        tugas(id, t, new Tugas() {
            @Override public String jalan(File f) throws Exception {
                String n = bersih(nama), tp = tipe(n, jenis);
                Uri u;
                if (Utama.android10()) {
                    ContentResolver r = a.getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put("_display_name", n);
                    v.put("mime_type", tp);
                    v.put("relative_path", Environment.DIRECTORY_DOWNLOADS + "/ekoffice");
                    v.put("is_pending", 1);
                    u = r.insert(Uri.parse("content://media/external/downloads"), v);
                    if (u == null) throw new IOException("Folder unduhan tidak bisa dipakai.");
                    try { salin(f, r.openOutputStream(u)); } catch (IOException e) { r.delete(u, null, null); throw e; }
                    v.clear();
                    v.put("is_pending", 0);
                    r.update(u, v, null, null);
                    n = nama(u, tp);
                } else {
                    File d = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "ekoffice");
                    if (!d.isDirectory() && !d.mkdirs()) throw new IOException("Folder unduhan tidak bisa dibuat.");
                    File x = new File(d, n);
                    int p = n.lastIndexOf('.');
                    for (int i = 2; x.exists(); i++) x = new File(d, (p > 0 ? n.substring(0, p) : n) + " (" + i + ")" + (p > 0 ? n.substring(p) : ""));
                    salin(f, new FileOutputStream(x));
                    android.media.MediaScannerConnection.scanFile(a, new String[]{x.getPath()}, new String[]{tp}, null);
                    n = x.getName();
                    u = null;
                }
                String di = "Unduhan/ekoffice/" + n;
                if (u != null) hasil.put(di, u);
                return di;
            }
        });
    }

    /** Buka file yang baru diunduh dengan aplikasi pilihan pengguna. */
    @JavascriptInterface
    public void lihat(String di) {
        Uri u = hasil.get(di);
        if (u == null) { a.pesan("Buka aplikasi File, lalu folder " + di); return; }
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, a.getContentResolver().getType(u)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { a.startActivity(Intent.createChooser(i, "Buka dengan")); } catch (ActivityNotFoundException e) { a.pesan("Tidak ada aplikasi untuk file ini."); }
    }

    @JavascriptInterface
    public void cetak(final int id, String t, final String judul) {
        tugas(id, t, new Tugas() {
            @Override public String jalan(File f) throws Exception {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                salin(f, o);
                final String html = o.toString("UTF-8");
                a.runOnUiThread(new Runnable() {
                    @Override public void run() {
                        cetakan = new WebView(a);
                        cetakan.getSettings().setAllowFileAccess(false);
                        cetakan.setWebViewClient(new WebViewClient() {
                            private boolean sudah;
                            @Override public void onPageFinished(WebView v, String u) {
                                if (sudah) return;
                                sudah = true;
                                String n = judul == null || judul.isEmpty() ? "ekoffice" : judul;
                                ((PrintManager) a.getSystemService(Context.PRINT_SERVICE)).print(n, v.createPrintDocumentAdapter(n), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                            }
                        });
                        cetakan.loadDataWithBaseURL("https://" + Utama.HOST + "/cetak", html, "text/html", "utf-8", null);
                    }
                });
                return "";
            }
        });
    }

    /* ---------- AI ---------- */

    @JavascriptInterface
    public void http(final int id, final String alamat, final String kepala, final String isi) {
        kerja.execute(new Runnable() {
            @Override public void run() {
                HttpURLConnection c = null;
                try {
                    URL u = new URL(alamat);
                    if (!"http".equals(u.getProtocol()) && !"https".equals(u.getProtocol())) throw new IOException("alamat");
                    c = (HttpURLConnection) u.openConnection();
                    sambungan.put(id, c);
                    c.setConnectTimeout(12000);
                    c.setReadTimeout(isi.isEmpty() ? 20000 : 600000);
                    c.setInstanceFollowRedirects(false);
                    JSONObject h = new JSONObject(kepala);
                    for (Iterator<String> i = h.keys(); i.hasNext(); ) { String k = i.next(); c.setRequestProperty(k, h.getString(k)); }
                    if (!isi.isEmpty()) {
                        c.setRequestMethod("POST");
                        c.setDoOutput(true);
                        OutputStream o = c.getOutputStream();
                        try { o.write(isi.getBytes("UTF-8")); } finally { o.close(); }
                    }
                    int kode = c.getResponseCode();
                    InputStream i = kode >= 400 ? c.getErrorStream() : c.getInputStream();
                    ByteArrayOutputStream o = new ByteArrayOutputStream();
                    if (i != null) try { salin(i, o); } finally { i.close(); }
                    balas(id, true, new JSONObject().put("http", kode).put("body", o.toString("UTF-8")).toString());
                } catch (SocketTimeoutException e) { balas(id, false, "timeout"); }
                catch (SSLException e) { balas(id, false, "ssl"); }
                catch (Exception e) { balas(id, false, "gagal"); }
                finally { sambungan.remove(id); if (c != null) c.disconnect(); }
            }
        });
    }

    /** Permintaan AI yang membawa atau menghasilkan file (gambar, suara, video). Badannya diambil dari titipan t, kosong berarti GET. Jawabannya ditaruh di titipan baru. */
    @JavascriptInterface
    public void kirimAI(final int id, final String alamat, final String kepala, final String t) {
        kerja.execute(new Runnable() {
            @Override public void run() {
                HttpURLConnection c = null;
                try {
                    URL u = new URL(alamat);
                    if (!"https".equals(u.getProtocol()) && !"http".equals(u.getProtocol())) throw new IOException("alamat");
                    JSONObject h = new JSONObject(kepala);
                    int kode = 0;
                    for (int k = 0; k < 4; k++) {
                        c = (HttpURLConnection) u.openConnection();
                        sambungan.put(id, c);
                        c.setConnectTimeout(12000);
                        c.setReadTimeout(600000);
                        c.setInstanceFollowRedirects(false);
                        // Key tidak ikut ke alamat pengalihan
                        if (k == 0) for (Iterator<String> i = h.keys(); i.hasNext(); ) { String n = i.next(); c.setRequestProperty(n, h.getString(n)); }
                        if (k == 0 && !t.isEmpty()) {
                            File f = titipan(t);
                            c.setRequestMethod("POST");
                            c.setDoOutput(true);
                            c.setFixedLengthStreamingMode(f.length());
                            salin(f, c.getOutputStream());
                        }
                        kode = c.getResponseCode();
                        String l = c.getHeaderField("Location");
                        if (!t.isEmpty() || kode < 301 || kode > 308 || l == null) break;
                        u = new URL(u, l);
                        if (!"https".equals(u.getProtocol())) throw new IOException("alamat");
                        c.disconnect();
                    }
                    InputStream i = kode >= 400 ? c.getErrorStream() : c.getInputStream();
                    String r = mulai();
                    FileOutputStream o = new FileOutputStream(titipan(r));
                    try { if (i != null) try { salin(i, o); } finally { i.close(); } } finally { o.close(); }
                    String tp = c.getContentType();
                    balas(id, true, new JSONObject().put("http", kode).put("type", tp == null ? "" : tp).put("key", r).toString());
                } catch (SocketTimeoutException e) { balas(id, false, "timeout"); }
                catch (SSLException e) { balas(id, false, "ssl"); }
                catch (Exception e) { balas(id, false, "gagal"); }
                finally { sambungan.remove(id); if (!t.isEmpty()) titipan(t).delete(); if (c != null) c.disconnect(); }
            }
        });
    }

    /** Titipan Kirim langsung di server ekoffice (api.php). Badan permintaan diambil dari titipan t, jawabannya ditaruh di titipan baru. */
    @JavascriptInterface
    public void server(final int id, final String alamat, final boolean post, final String t) {
        kerja.execute(new Runnable() {
            @Override public void run() {
                HttpURLConnection c = null;
                try {
                    URL u = new URL(alamat);
                    if (!u.getPath().endsWith("/api.php") || (!"http".equals(u.getProtocol()) && !"https".equals(u.getProtocol()))) throw new IOException("alamat");
                    c = (HttpURLConnection) u.openConnection();
                    c.setConnectTimeout(12000);
                    c.setReadTimeout(60000);
                    c.setInstanceFollowRedirects(false);
                    c.setRequestProperty("X-Meja", "1");
                    if (post) {
                        c.setRequestMethod("POST");
                        c.setDoOutput(true);
                        c.setRequestProperty("Content-Type", "application/octet-stream");
                        File f = t.isEmpty() ? null : titipan(t);
                        c.setFixedLengthStreamingMode(f == null ? 0 : f.length());
                        OutputStream o = c.getOutputStream();
                        if (f == null) o.close(); else salin(f, o);
                    }
                    int kode = c.getResponseCode();
                    InputStream i = kode >= 400 ? c.getErrorStream() : c.getInputStream();
                    String r = mulai();
                    FileOutputStream o = new FileOutputStream(titipan(r));
                    try { if (i != null) try { salin(i, o); } finally { i.close(); } } finally { o.close(); }
                    String tp = c.getContentType();
                    balas(id, true, new JSONObject().put("http", kode).put("type", tp == null ? "" : tp).put("key", r).toString());
                } catch (Exception e) { balas(id, false, "gagal"); }
                finally { if (!t.isEmpty()) titipan(t).delete(); if (c != null) c.disconnect(); }
            }
        });
    }

    @JavascriptInterface
    public void stop(int id) {
        final HttpURLConnection c = sambungan.remove(id);
        if (c != null) kerja.execute(new Runnable() { @Override public void run() { c.disconnect(); } });
    }

    /* ---------- pembaruan aplikasi dan halaman dari internet ---------- */

    @JavascriptInterface
    public String versi() throws JSONException {
        android.content.pm.PackageInfo p = Pembaruan.ini(a);
        return new JSONObject().put("code", p.versionCode).put("name", p.versionName).toString();
    }

    /** true bila internet yang dipakai tidak berbayar per data, biasanya WiFi. */
    @JavascriptInterface
    public boolean hemat() { return !((android.net.ConnectivityManager) a.getSystemService(Context.CONNECTIVITY_SERVICE)).isActiveNetworkMetered(); }

    @JavascriptInterface
    public void ambil(final int id, final String alamat, final int kode, final int besar, final String sha) {
        kerja.execute(new Runnable() {
            @Override public void run() {
                try {
                    Pembaruan.ambil(a, alamat, kode, besar, sha, new Pembaruan.Maju() { @Override public void persen(int n) { a.js("window.__maju&&window.__maju(" + n + ")"); } });
                    balas(id, true, "");
                } catch (Exception e) { balas(id, false, e.getClass() == IOException.class ? e.getMessage() : "Unduhan pembaruan terputus. Coba lagi."); }
            }
        });
    }

    /** Editor yang sudah diunduh dan yang belum, lihat Editor.keadaan. */
    @JavascriptInterface
    public String editor() throws IOException, JSONException { return editor.keadaan(); }

    @JavascriptInterface
    public void situsEditor(String alamat) { editor.situs(alamat); }

    @JavascriptInterface
    public void stopEditor(String app) { editor.batalkan(app); }

    @JavascriptInterface
    public void ambilEditor(final int id, final String app, final int tingkat) {
        kerja.execute(new Runnable() {
            @Override public void run() {
                try {
                    editor.ambil(app, tingkat, new Editor.Maju() { @Override public void sampai(long n, long t) { a.js("window.__editor&&window.__editor(" + id + "," + n + "," + t + ")"); } });
                    balas(id, true, "");
                } catch (Editor.BedaVersi e) { balas(id, false, "versi"); }
                catch (IOException e) { String m = e.getMessage(); balas(id, false, "batal".equals(m) || "ruang".equals(m) ? m : "internet"); }
            }
        });
    }

    @JavascriptInterface
    public void hapusEditor(final int id, final String app) {
        kerja.execute(new Runnable() {
            @Override public void run() { try { editor.hapus(app); balas(id, true, ""); } catch (IOException e) { balas(id, false, e.getMessage()); } }
        });
    }

    @JavascriptInterface
    public void perbarui(final int id, final int kode, final String sha) {
        final Jembatan j = this;
        kerja.execute(new Runnable() {
            @Override public void run() {
                try { Pembaruan.pasang(a.getApplicationContext(), kode, sha, j, id); }
                catch (Exception e) { balas(id, false, e.getClass() == IOException.class ? e.getMessage() : "Android tidak bisa memasang pembaruan ini."); }
            }
        });
    }

    @JavascriptInterface
    public void laman(final String alamat, final String judul) {
        if (alamat == null || !alamat.startsWith("https://")) return;
        a.runOnUiThread(new Runnable() { @Override public void run() { a.laman(alamat, judul); } });
    }

    @JavascriptInterface
    public void bawaan() {
        a.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", a.getPackageName(), null)));
    }
}
