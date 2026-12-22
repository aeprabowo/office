package id.ekoffice.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** Mengunduh dan memasang versi baru. Android sendiri menolak APK yang kunci tanda tangannya berbeda. */
public class Pembaruan extends BroadcastReceiver {
    private static final int SAMA = 64 * 1024;
    /** Pekerjaan pasang yang sedang ditunggu halaman. */
    private static volatile Jembatan tunggu;
    private static volatile int tungguId;

    interface Maju { void persen(int n); }

    static PackageInfo ini(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0); } catch (PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); }
    }

    private static File file(Context c, int kode) { return new File(c.getCacheDir(), "pembaruan-" + kode + ".apk"); }

    /** Hapus unduhan yang versinya sudah terpasang. */
    static void rapikan(Context c) {
        File[] l = c.getCacheDir().listFiles();
        if (l == null) return;
        int k = ini(c).versionCode;
        for (File f : l) if (f.getName().matches("pembaruan-\\d+\\.(apk|unduh)") && Integer.parseInt(f.getName().replaceAll("\\D", "")) <= k) f.delete();
    }

    private static String hex(MessageDigest m) {
        StringBuilder s = new StringBuilder();
        for (byte b : m.digest()) s.append(String.format("%02x", b));
        return s.toString();
    }

    private static boolean cocok(File f, String sha) throws Exception {
        if (!f.isFile()) return false;
        MessageDigest m = MessageDigest.getInstance("SHA-256");
        InputStream i = new FileInputStream(f);
        try { byte[] b = new byte[SAMA]; int n; while ((n = i.read(b)) > 0) m.update(b, 0, n); } finally { i.close(); }
        return hex(m).equalsIgnoreCase(sha);
    }

    static synchronized void ambil(Context c, String alamat, int kode, long besar, String sha, Maju maju) throws Exception {
        File jadi = file(c, kode), f = new File(c.getCacheDir(), "pembaruan-" + kode + ".unduh");
        if (cocok(jadi, sha)) return;
        URL u = new URL(alamat);
        if (!"https".equals(u.getProtocol())) throw new IOException("Alamat pembaruan harus https.");
        if (c.getCacheDir().getUsableSpace() < besar * 5 / 2) throw new IOException("Ruang di HP tidak cukup untuk pembaruan.");
        HttpURLConnection s = (HttpURLConnection) u.openConnection();
        try {
            s.setConnectTimeout(15000);
            s.setReadTimeout(60000);
            s.setInstanceFollowRedirects(false);
            s.setRequestProperty("Accept-Encoding", "identity");
            if (s.getResponseCode() != 200) throw new IOException("File pembaruan tidak ditemukan di server.");
            InputStream i = s.getInputStream();
            OutputStream o = new FileOutputStream(f);
            try {
                byte[] b = new byte[SAMA];
                long sudah = 0;
                int n, p = 0;
                while ((n = i.read(b)) > 0) {
                    o.write(b, 0, n);
                    sudah += n;
                    if (sudah > besar) break;
                    int q = (int) (sudah * 100 / besar);
                    if (q > p) { p = q; maju.persen(q); }
                }
            } finally { o.close(); i.close(); }
            if (!cocok(f, sha)) throw new IOException("Unduhan pembaruan tidak utuh. Coba lagi nanti.");
            if (!f.renameTo(jadi)) throw new IOException("Unduhan pembaruan tidak bisa disimpan.");
        } finally { s.disconnect(); f.delete(); }
    }

    static void pasang(Context c, int kode, String sha, Jembatan j, int id) throws Exception {
        File f = file(c, kode);
        if (!cocok(f, sha)) { f.delete(); throw new IOException("Unduhan pembaruan tidak ada. Coba lagi."); }
        PackageInfo p = c.getPackageManager().getPackageArchiveInfo(f.getPath(), 0);
        if (p == null || !c.getPackageName().equals(p.packageName) || p.versionCode <= ini(c).versionCode) { f.delete(); throw new IOException("File pembaruan ini bukan versi baru ekoffice."); }
        PackageInstaller k = c.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo x : k.getMySessions()) try { k.abandonSession(x.getSessionId()); } catch (RuntimeException e) { /* sudah selesai */ }
        PackageInstaller.SessionParams q = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        q.setAppPackageName(c.getPackageName());
        q.setSize(f.length());
        // Android 12 ke atas boleh memperbarui dirinya tanpa bertanya lagi (USER_ACTION_NOT_REQUIRED = 2). Bila syaratnya kurang, Android tetap bertanya.
        if (Build.VERSION.SDK_INT >= 31) try { q.getClass().getMethod("setRequireUserAction", int.class).invoke(q, 2); } catch (ReflectiveOperationException e) { /* Android bertanya */ }
        int nomor = k.createSession(q);
        PackageInstaller.Session s = k.openSession(nomor);
        boolean kirim = false;
        try {
            OutputStream o = s.openWrite("ekoffice", 0, f.length());
            InputStream i = new FileInputStream(f);
            try { byte[] b = new byte[SAMA]; int n; while ((n = i.read(b)) > 0) o.write(b, 0, n); s.fsync(o); } finally { i.close(); o.close(); }
            tunggu = j;
            tungguId = id;
            // FLAG_MUTABLE: Android menambahkan hasil pemasangan ke Intent ini
            int tanda = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0);
            s.commit(PendingIntent.getBroadcast(c, nomor, new Intent(c, Pembaruan.class), tanda).getIntentSender());
            kirim = true;
        } finally { if (!kirim) s.abandon(); s.close(); }
    }

    /** Kabar dari pemasang Android. Penerima ini tidak dibuka untuk aplikasi lain. */
    @Override
    public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        Jembatan j = tunggu;
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent t = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (t != null) try { c.startActivity(t.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return; } catch (RuntimeException e) { /* dilaporkan di bawah */ }
        }
        if (j == null) return;
        tunggu = null;
        if (st == PackageInstaller.STATUS_SUCCESS) j.balas(tungguId, true, "ok");
        else if (st == PackageInstaller.STATUS_FAILURE_ABORTED) j.balas(tungguId, true, "");
        else if (st == PackageInstaller.STATUS_FAILURE_STORAGE) j.balas(tungguId, false, "Ruang di HP tidak cukup untuk memasang pembaruan.");
        else if (st == PackageInstaller.STATUS_FAILURE_CONFLICT) j.balas(tungguId, false, "Pembaruan ditolak Android karena tanda tangannya berbeda.");
        else j.balas(tungguId, false, "Android tidak bisa memasang pembaruan ini.");
    }
}
