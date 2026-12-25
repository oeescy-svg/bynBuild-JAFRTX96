package com.jaafar.tasksouq;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.widget.Toast;

public class MainActivity extends Activity {
    private WebView web;
    // Set this to your deployed HTTPS website before building the APK.
    private static final String APP_URL = "https://YOUR-DOMAIN.example";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient());
        setContentView(web);
        if (APP_URL.contains("YOUR-DOMAIN")) {
            Toast.makeText(this, "اربط التطبيق بعنوان موقعك HTTPS أولاً", Toast.LENGTH_LONG).show();
            web.loadData("<meta charset='utf-8'><div dir='rtl' style='font-family:sans-serif;padding:24px'>TaskSouq<br>يرجى وضع رابط الاستضافة HTTPS داخل MainActivity.java ثم بناء APK.</div>", "text/html", "UTF-8");
        } else web.loadUrl(APP_URL);
    }
    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}