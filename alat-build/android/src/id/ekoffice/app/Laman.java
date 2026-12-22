package id.ekoffice.app;

import android.app.Dialog;
import android.graphics.Color;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Halaman dari internet (donasi) di layar sendiri. Sengaja tanpa EkoHP, supaya situs lain tidak bisa menyentuh file pengguna. */
class Laman extends Dialog {
    private final Utama a;
    private WebView w;

    Laman(Utama a, final String alamat, String judul) {
        super(a, R.style.Eko);
        this.a = a;
        LinearLayout l = new LinearLayout(a), b = new LinearLayout(a);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackgroundColor(0xFF14432F);
        b.setGravity(Gravity.CENTER_VERTICAL);
        b.addView(tombol("Tutup", new View.OnClickListener() { @Override public void onClick(View v) { dismiss(); } }));
        TextView t = teks(judul);
        t.setGravity(Gravity.CENTER);
        b.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        b.addView(tombol("Browser", new View.OnClickListener() { @Override public void onClick(View v) { Laman.this.a.luar(Uri.parse(alamat)); } }));
        l.addView(b);
        w = new WebView(a);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        w.setWebViewClient(new WebViewClient() {
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String x = r.getUrl().getScheme();
                if ("http".equals(x) || "https".equals(x) || "about".equals(x) || "blob".equals(x) || "data".equals(x)) return false;
                // tautan ke aplikasi pembayaran, hanya bila diketuk pengguna
                if (x != null && r.hasGesture() && !"intent".equals(x) && !"file".equals(x) && !"content".equals(x) && !"ekoffice".equals(x)) Laman.this.a.luar(r.getUrl());
                return true;
            }
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { dismiss(); return true; }
        });
        w.setWebChromeClient(a.krom());
        w.setDownloadListener(a.unduhan());
        l.addView(w, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(l);
        getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        w.loadUrl(alamat);
    }

    private TextView teks(String s) {
        TextView t = new TextView(a);
        int p = (int) (14 * a.getResources().getDisplayMetrics().density);
        t.setPadding(p, p, p, p);
        t.setText(s);
        t.setTextSize(16);
        t.setTextColor(Color.WHITE);
        return t;
    }

    private TextView tombol(String s, View.OnClickListener k) {
        TextView t = teks(s);
        t.setTextColor(0xFFF0C75E);
        t.setClickable(true);
        t.setFocusable(true);
        t.setOnClickListener(k);
        return t;
    }

    @Override public void onBackPressed() { if (w != null && w.canGoBack()) w.goBack(); else dismiss(); }

    @Override public void dismiss() {
        super.dismiss();
        if (w != null) { ((ViewGroup) w.getParent()).removeView(w); w.destroy(); w = null; }
    }
}
