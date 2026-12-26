package id.ekoffice.app;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Editor tidak ikut di dalam APK. Berkasnya diambil dari alamat web ekoffice saat editor pertama kali dibuka.
 * Daftar berkas dan sidiknya (editor/unduhan.json) ada di dalam APK, jadi berkas yang bukan pasangan versi ini selalu ditolak.
 * Berkas disimpan dengan nama sidiknya: yang tidak berubah tetap terpakai setelah aplikasi diperbarui.
 */
class Editor {
    static final String SITUS = "https://office.andrieko.my.id/";
    private static final int UTAS = 5, SAMA = 64 * 1024;

    /** Berkas di server bukan pasangan versi aplikasi ini. */
    static class BedaVersi extends IOException { BedaVersi(String p) { super(p); } }

    /** tingkat 1: wajib untuk membuka editor, 2: pelengkap (font, gambar), 3: berat dan jarang dipakai (model AI, pembaca teks). */
    private static class Berkas { String p, sha; long besar; int tingkat; }
    interface Maju { void sampai(long sudah, long total); }

    private final Context c;
    private final File dir;
    private Map<String, List<Berkas>> isi; // per editor
    private Map<String, Berkas> alamat; // per letak berkas
    private final Set<String> batal = new HashSet<String>();
    private final AtomicInteger nomor = new AtomicInteger();

    Editor(Context c) { this.c = c.getApplicationContext(); dir = new File(c.getNoBackupFilesDir(), "editor"); }

    private synchronized void muat() throws IOException {
        if (isi != null) return;
        Map<String, List<Berkas>> m = new LinkedHashMap<String, List<Berkas>>();
        Map<String, Berkas> n = new HashMap<String, Berkas>();
        try {
            InputStream i = c.getAssets().open("www/editor/unduhan.json");
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            try { byte[] b = new byte[SAMA]; int k; while ((k = i.read(b)) > 0) o.write(b, 0, k); } finally { i.close(); }
            JSONObject j = new JSONObject(o.toString("UTF-8"));
            for (Iterator<String> it = j.keys(); it.hasNext(); ) {
                String app = it.next();
                JSONArray l = j.getJSONArray(app);
                List<Berkas> d = new ArrayList<Berkas>();
                for (int x = 0; x < l.length(); x++) {
                    JSONArray r = l.getJSONArray(x);
                    Berkas f = new Berkas();
                    f.p = r.getString(0); f.besar = r.getLong(1); f.sha = r.getString(2); f.tingkat = r.getInt(3);
                    if (!f.sha.matches("[0-9a-f]{64}")) throw new IOException("Daftar editor rusak.");
                    d.add(f); n.put(f.p, f);
                }
                m.put(app, d);
            }
        } catch (JSONException e) { throw new IOException("Daftar editor rusak."); }
        dir.mkdirs();
        // buang sisa unduhan dan berkas yang tidak dipakai versi ini
        Set<String> pakai = new HashSet<String>();
        for (Berkas f : n.values()) pakai.add(f.sha);
        File[] ada = dir.listFiles();
        if (ada != null) for (File f : ada) if (!pakai.contains(f.getName())) f.delete();
        alamat = n; isi = m;
    }

    private Set<String> tersimpan() {
        Set<String> s = new HashSet<String>();
        String[] l = dir.list();
        if (l != null) for (String x : l) s.add(x);
        return s;
    }

    /** { editor: { ada, total: [t1, t2, t3], kurang: [t1, t2, t3] } } dalam byte. t2 mencakup t1, dan t3 mencakup semuanya. */
    String keadaan() throws IOException, JSONException {
        muat();
        Set<String> ada = tersimpan();
        JSONObject o = new JSONObject();
        for (Map.Entry<String, List<Berkas>> e : isi.entrySet()) {
            long punya = 0;
            long[] total = new long[3], kurang = new long[3];
            Set<String> lihat = new HashSet<String>();
            for (Berkas f : e.getValue()) if (lihat.add(f.sha)) {
                boolean y = ada.contains(f.sha);
                for (int k = f.tingkat - 1; k < 3; k++) { total[k] += f.besar; if (!y) kurang[k] += f.besar; }
                if (y) punya += f.besar;
            }
            o.put(e.getKey(), new JSONObject().put("ada", punya).put("total", larik(total)).put("kurang", larik(kurang)));
        }
        return o.toString();
    }

    private static JSONArray larik(long[] l) { JSONArray a = new JSONArray(); for (long x : l) a.put(x); return a; }

    void situs(String u) { if (u != null && u.startsWith("https://")) c.getSharedPreferences("editor", 0).edit().putString("situs", u).apply(); }
    private String situs() { return c.getSharedPreferences("editor", 0).getString("situs", SITUS); }

    /** Isi satu berkas editor. Bila belum ada, diambil dulu dari server. */
    InputStream buka(String p) throws IOException {
        muat();
        Berkas f = alamat.get(p);
        if (f == null) throw new FileNotFoundException(p);
        File t = new File(dir, f.sha);
        if (!t.isFile()) synchronized (f) { if (!t.isFile()) unduh(f, null, null); }
        return new FileInputStream(t);
    }

    private boolean dibatalkan(String app) { synchronized (batal) { return batal.contains(app); } }
    void batalkan(String app) { synchronized (batal) { batal.add(app); } }

    /** Ambil semua berkas sebuah editor sampai tingkat tertentu yang belum ada. Unduhan yang terputus dilanjutkan dari berkas terakhir. */
    void ambil(final String app, int tingkat, final Maju maju) throws IOException {
        muat();
        List<Berkas> d = isi.get(app);
        if (d == null) throw new FileNotFoundException(app);
        synchronized (batal) { batal.remove(app); }
        Set<String> ada = tersimpan();
        final ConcurrentLinkedQueue<Berkas> antre = new ConcurrentLinkedQueue<Berkas>();
        long t = 0;
        for (Berkas f : d) if (f.tingkat <= tingkat && ada.add(f.sha)) { antre.add(f); t += f.besar; }
        if (antre.isEmpty()) return;
        if (dir.getUsableSpace() < t + 20L * 1024 * 1024) throw new IOException("ruang");
        final long total = t;
        final long[] sudah = {0, 0}; // byte, waktu kabar terakhir
        final IOException[] salah = {null};
        final Maju hitung = new Maju() {
            @Override public void sampai(long n, long x) {
                long s;
                synchronized (sudah) {
                    sudah[0] += n; s = sudah[0];
                    long w = System.currentTimeMillis();
                    if (w - sudah[1] < 150) return;
                    sudah[1] = w;
                }
                maju.sampai(s, total);
            }
        };
        Thread[] l = new Thread[Math.min(UTAS, antre.size())];
        for (int i = 0; i < l.length; i++) {
            l[i] = new Thread() {
                @Override public void run() {
                    for (Berkas f; (f = antre.poll()) != null; ) {
                        try { if (dibatalkan(app)) throw new IOException("batal"); synchronized (f) { if (!new File(dir, f.sha).isFile()) unduh(f, app, hitung); } }
                        catch (IOException e) { synchronized (salah) { if (salah[0] == null || e instanceof BedaVersi) salah[0] = e; } antre.clear(); }
                    }
                }
            };
            l[i].start();
        }
        for (Thread x : l) try { x.join(); } catch (InterruptedException e) { batalkan(app); throw new IOException("batal"); }
        if (salah[0] != null) throw salah[0];
        maju.sampai(total, total);
    }

    /** Ambil satu berkas dan periksa sidiknya. Gangguan jaringan dicoba sampai tiga kali. */
    private void unduh(Berkas f, String app, Maju maju) throws IOException {
        for (int kali = 1; ; kali++) {
            long[] n = {0};
            try { sekali(f, app, maju, n); return; }
            catch (IOException e) {
                if (maju != null) maju.sampai(-n[0], 0);
                if (e instanceof BedaVersi || "batal".equals(e.getMessage()) || kali >= 3) throw e;
                try { Thread.sleep(700L * kali); } catch (InterruptedException x) { throw new IOException("batal"); }
            }
        }
    }

    private void sekali(Berkas f, String app, Maju maju, long[] n) throws IOException {
        StringBuilder u = new StringBuilder(situs());
        for (String s : f.p.split("/")) { if (u.charAt(u.length() - 1) != '/') u.append('/'); u.append(android.net.Uri.encode(s)); }
        File sisa = new File(dir, "unduh-" + nomor.incrementAndGet());
        HttpURLConnection s = (HttpURLConnection) new URL(u.toString()).openConnection(); // gzip diminta dan dibuka sendiri oleh Android
        boolean beres = false;
        try {
            s.setConnectTimeout(15000);
            s.setReadTimeout(30000);
            s.setInstanceFollowRedirects(false);
            s.setUseCaches(false);
            int kode = s.getResponseCode();
            if (kode == 404 || kode == 410) throw new BedaVersi(f.p);
            if (kode != 200) throw new IOException("http " + kode);
            MessageDigest m;
            try { m = MessageDigest.getInstance("SHA-256"); } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
            InputStream i = s.getInputStream();
            OutputStream o = new FileOutputStream(sisa);
            try {
                byte[] b = new byte[SAMA];
                int k;
                while ((k = i.read(b)) > 0) {
                    if (app != null && dibatalkan(app)) throw new IOException("batal");
                    o.write(b, 0, k); m.update(b, 0, k); n[0] += k;
                    if (n[0] > f.besar) throw new BedaVersi(f.p);
                    if (maju != null) maju.sampai(k, 0);
                }
            } finally { o.close(); i.close(); }
            StringBuilder h = new StringBuilder();
            for (byte x : m.digest()) h.append(String.format("%02x", x));
            if (!h.toString().equals(f.sha)) throw new BedaVersi(f.p);
            if (!sisa.renameTo(new File(dir, f.sha))) throw new IOException("ruang");
            beres = true;
        } finally { sisa.delete(); if (!beres) s.disconnect(); } // sambungan yang berhasil dipakai lagi untuk berkas berikutnya
    }

    /** Hapus berkas sebuah editor, kecuali yang juga dipakai editor lain yang sudah lengkap. */
    void hapus(String app) throws IOException {
        muat();
        List<Berkas> d = isi.get(app);
        if (d == null) return;
        Set<String> ada = tersimpan(), simpan = new HashSet<String>();
        for (Map.Entry<String, List<Berkas>> e : isi.entrySet()) if (!e.getKey().equals(app)) {
            boolean lengkap = true;
            for (Berkas f : e.getValue()) if (f.tingkat == 1 && !ada.contains(f.sha)) { lengkap = false; break; }
            if (lengkap) for (Berkas f : e.getValue()) simpan.add(f.sha);
        }
        for (Berkas f : d) if (!simpan.contains(f.sha)) new File(dir, f.sha).delete();
    }
}
