package com.mono.focusdiary;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.Toast;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {

    private static final int REQ_IMPORT_FILE = 1001;
    private static final int REQ_EXPORT_FILE = 1002;

    private WebView webView;
    private ValueCallback<Uri[]> pendingFileCallback;
    private String pendingExportJson;
    private String currentLang = "zh-CN";

    private String tr(String zhCn, String zhTw, String en, String ja, String ko) {
        if ("zh-TW".equals(currentLang)) return zhTw;
        if ("en".equals(currentLang)) return en;
        if ("ja".equals(currentLang)) return ja;
        if ("ko".equals(currentLang)) return ko;
        return zhCn;
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(Color.BLACK);
        window.setNavigationBarColor(Color.BLACK);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.WHITE);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);

        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.addJavascriptInterface(new MonoBridge(), "MonoAndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && url.startsWith("file:///android_asset/")) {
                    return false;
                }
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("MONO")
                        .setMessage(message)
                        .setPositiveButton(tr("确定", "確定", "OK", "OK", "확인"), (dialog, which) -> result.confirm())
                        .setOnCancelListener(dialog -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("MONO")
                        .setMessage(message)
                        .setPositiveButton(tr("确认", "確認", "Confirm", "確認", "확인"), (dialog, which) -> result.confirm())
                        .setNegativeButton(tr("取消", "取消", "Cancel", "キャンセル", "취소"), (dialog, which) -> result.cancel())
                        .setOnCancelListener(dialog -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, final JsPromptResult result) {
                final EditText input = new EditText(MainActivity.this);
                if (defaultValue != null) {
                    input.setText(defaultValue);
                }
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("MONO")
                        .setMessage(message)
                        .setView(input)
                        .setPositiveButton(tr("确定", "確定", "OK", "OK", "확인"), (dialog, which) -> result.confirm(input.getText().toString()))
                        .setNegativeButton(tr("取消", "取消", "Cancel", "キャンセル", "취소"), (dialog, which) -> result.cancel())
                        .setOnCancelListener(dialog -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (pendingFileCallback != null) {
                    pendingFileCallback.onReceiveValue(null);
                }
                pendingFileCallback = filePathCallback;

                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, tr("选择 JSON 备份文件", "選擇 JSON 備份檔案", "Select JSON Backup", "JSONバックアップを選択", "JSON 백업 파일 선택")), REQ_IMPORT_FILE);
                } catch (Exception e) {
                    pendingFileCallback = null;
                    Toast.makeText(MainActivity.this, tr("无法打开文件选择器", "無法開啟檔案選擇器", "Cannot open file picker", "ファイル選択を開けません", "파일 선택기를 열 수 없습니다"), Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl("file:///android_asset/www/index.html");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_IMPORT_FILE) {
            if (pendingFileCallback != null) {
                Uri[] results = null;
                if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
                pendingFileCallback.onReceiveValue(results);
                pendingFileCallback = null;
            }
        } else if (requestCode == REQ_EXPORT_FILE) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingExportJson != null) {
                Uri uri = data.getData();
                try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                    if (os != null) {
                        os.write(pendingExportJson.getBytes(StandardCharsets.UTF_8));
                        os.flush();
                        Toast.makeText(this, tr("备份文件已保存", "備份檔案已儲存", "Backup saved", "バックアップを保存しました", "백업 파일이 저장되었습니다"), Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    Toast.makeText(this, tr("保存失败：", "儲存失敗：", "Save failed: ", "保存に失敗：", "저장 실패: ") + e.getMessage(), Toast.LENGTH_SHORT).show();
                }
            }
            pendingExportJson = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private class MonoBridge {
        @JavascriptInterface
        public void copyText(final String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("MONO Summary", text));
                }
            });
        }

        @JavascriptInterface
        public void exportJson(final String filename, final String jsonContent) {
            runOnUiThread(() -> {
                pendingExportJson = jsonContent;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, filename);
                try {
                    startActivityForResult(intent, REQ_EXPORT_FILE);
                } catch (Exception e) {
                    pendingExportJson = null;
                    Toast.makeText(MainActivity.this, tr("无法启动文件保存", "無法啟動檔案儲存", "Cannot start file save", "ファイル保存を開始できません", "파일 저장을 시작할 수 없습니다"), Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void setLanguage(final String lang) {
            if (lang != null && !lang.isEmpty()) {
                currentLang = lang;
            }
        }

        @JavascriptInterface
        public void setThemeMode(final String theme) {
            runOnUiThread(() -> {
                boolean dark = "dark".equals(theme);
                Window window = getWindow();
                if (dark) {
                    window.setStatusBarColor(Color.BLACK);
                    window.setNavigationBarColor(Color.BLACK);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        View decor = window.getDecorView();
                        decor.setSystemUiVisibility(0);
                    }
                } else {
                    window.setStatusBarColor(Color.WHITE);
                    window.setNavigationBarColor(Color.BLACK);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        View decor = window.getDecorView();
                        decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
                    }
                }
            });
        }
    }
}
