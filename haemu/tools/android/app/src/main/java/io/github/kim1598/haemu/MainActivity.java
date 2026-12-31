package io.github.kim1598.haemu;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** 앱 안에 담은 게임을 연다. 주소는 웹과 같아서 친구에게 보내는 방 주소도 그대로 쓸 수 있다. */
public class MainActivity extends Activity {
  static final String HOST = "kim1598.github.io", PATH = "/mafia-liar/haemu/", HOME = "https://" + HOST + PATH;
  static final int OLDEST = 94;
  static int fell;
  WebView web;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (tooOld()) return;
    open();
  }

  boolean tooOld() {
    PackageInfo p = WebView.getCurrentWebViewPackage();
    if (p != null) {
      try { if (Integer.parseInt(p.versionName.split("\\.")[0]) >= OLDEST) return false; } catch (RuntimeException e) { return false; }
    }
    String id = p == null ? "com.google.android.webview" : p.packageName;
    new AlertDialog.Builder(this).setMessage(R.string.old).setCancelable(false)
      .setPositiveButton(R.string.update, (d, w) -> { go(Uri.parse("https://play.google.com/store/apps/details?id=" + id)); finish(); }).show();
    return true;
  }

  void open() {
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(11, 19, 31));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    web.setHorizontalScrollBarEnabled(false);
    web.setHapticFeedbackEnabled(false);
    web.setOnLongClickListener(v -> !typing());
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setTextZoom(100);
    s.setUserAgentString(s.getUserAgentString() + " HaemuApp/" + BuildConfig.VERSION_NAME);
    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
    web.addJavascriptInterface(new Bridge(), "HaemuNative");
    web.setWebViewClient(new Client());
    FrameLayout box = new FrameLayout(this);
    box.addView(web);
    // 자판이 올라오면 그만큼 줄여 이름과 코드 칸이 가려지지 않게 한다
    if (Build.VERSION.SDK_INT >= 30) box.setOnApplyWindowInsetsListener((v, in) -> { v.setPadding(0, 0, 0, in.getInsets(WindowInsets.Type.ime()).bottom); return new WindowInsets.Builder(in).setInsets(WindowInsets.Type.ime(), Insets.NONE).build(); });
    setContentView(box);
    hideBars();
    web.loadUrl(HOME);
  }

  boolean typing() { return web.getHitTestResult().getType() == WebView.HitTestResult.EDIT_TEXT_TYPE; }

  void go(Uri u) { try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (RuntimeException e) { /* 열 앱이 없다 */ } }

  @SuppressWarnings("deprecation") void hideBars() {
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
      | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }

  @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on) hideBars(); }
  @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
  @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
  @Override protected void onDestroy() { drop(); super.onDestroy(); }

  void drop() {
    if (web == null) return;
    WebView w = web;
    web = null;
    if (w.getParent() instanceof ViewGroup) ((ViewGroup) w.getParent()).removeView(w);
    w.destroy();
  }

  @SuppressWarnings("deprecation") @Override public void onBackPressed() {
    if (web == null) { finish(); return; }
    web.evaluateJavascript("window.haemuBack ? haemuBack() : 0", r -> { if (!"1".equals(r)) finish(); });
  }

  class Bridge {
    // 같은 와이파이의 친구가 바로 찾아올 수 있게, 이 폰의 와이파이(또는 핫스팟) 주소를 게임에 알려 준다
    @JavascriptInterface public String lan() {
      StringBuilder s = new StringBuilder();
      try {
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
          if (!n.isUp() || !n.getName().matches("(wlan|swlan|ap|eth).*")) continue;
          for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) s.append(s.length() > 0 ? "," : "").append(a.getHostAddress());
        }
      } catch (Exception e) { /* 못 알아내면 없이 한다 */ }
      return s.toString();
    }

    @JavascriptInterface public void share(String text) {
      runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), getString(R.string.share))));
    }
  }

  class Client extends WebViewClient {
    boolean ours(Uri u) { return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(PATH); }

    // 게임 파일은 모두 앱 안에서 꺼낸다. 인터넷으로는 친구 연결과 접속자 수 세기만 나간다
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
      Uri u = q.getUrl();
      if (!ours(u)) return null;
      String f = u.getPath().substring(PATH.length());
      if (f.isEmpty()) f = "index.html";
      Map<String, String> h = new HashMap<>();
      h.put("Cache-Control", "no-cache");
      h.put("Access-Control-Allow-Origin", "https://" + HOST);
      try { return new WebResourceResponse(type(f), f.matches(".*\\.(html|js|css|json)") ? "utf-8" : null, 200, "OK", h, getAssets().open("game/" + f)); }
      catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0])); }
    }

    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
      if (ours(q.getUrl())) return false;
      go(q.getUrl());
      return true;
    }

    // 기억 공간이 모자라 그림이 꺼지면 처음부터 다시 연다. 거듭 꺼지면 닫는다
    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
      if (web == v) { drop(); if (!isFinishing()) { if (++fell > 3) { fell = 0; finish(); } else open(); } }
      return true;
    }
  }

  static String type(String f) {
    switch (f.substring(f.lastIndexOf('.') + 1)) {
      case "html": return "text/html";
      case "js": return "text/javascript";
      case "css": return "text/css";
      case "json": return "application/json";
      case "webp": return "image/webp";
      case "png": return "image/png";
      case "jpg": return "image/jpeg";
      case "woff2": return "font/woff2";
      case "wasm": return "application/wasm";
      default: return "application/octet-stream";
    }
  }
}
