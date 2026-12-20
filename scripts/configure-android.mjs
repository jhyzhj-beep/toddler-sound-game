import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');

if (!fs.existsSync(androidDir)) {
  console.error('android/ directory not found. Run "npx cap add android" first.');
  process.exit(1);
}

// 1. Add audio permissions to AndroidManifest.xml
const manifestPath = path.join(androidDir, 'app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const perms = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
  ];
  for (const perm of perms) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace('<application', `    ${perm}\n    <application`);
    }
  }
  if (!manifest.includes('android.intent.action.TTS_SERVICE')) {
    const ttsQuery = `    <queries>
        <intent>
            <action android:name="android.intent.action.TTS_SERVICE" />
        </intent>
    </queries>\n`;
    manifest = manifest.replace('<application', `${ttsQuery}    <application`);
  }
  if (!manifest.includes('android:usesCleartextTraffic')) {
    manifest = manifest.replace(
      '<application',
      '<application android:usesCleartextTraffic="true"',
    );
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Updated AndroidManifest.xml with audio permissions, TTS queries, and cleartext LAN traffic.');
}

// 2. Patch MainActivity.java for immersive fullscreen, keep-screen-on, and WebView mic grant
const javaRoot = path.join(androidDir, 'app/src/main/java');
function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

const mainActivityPath = findMainActivity(javaRoot);
if (mainActivityPath) {
  const pkgMatch = fs
    .readFileSync(mainActivityPath, 'utf8')
    .match(/^package\s+([^;]+);/m);
  const pkgName = pkgMatch ? pkgMatch[1] : 'com.baby.toddlersoundgame';

  const patched = `package ${pkgName};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private TextToSpeech textToSpeech;
    private volatile boolean ttsReady = false;
    private String pendingText = null;
    private String pendingLang = "zh";
    private float pendingRate = 0.85f;
    private float pendingPitch = 1.1f;
    private String pendingUtteranceId = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUI();

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.RECORD_AUDIO}, 1001);
        }

        textToSpeech = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                ttsReady = true;
                textToSpeech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {}

                    @Override
                    public void onDone(String utteranceId) {
                        notifyJsTtsDone(utteranceId);
                    }

                    @Override
                    public void onError(String utteranceId) {
                        notifyJsTtsDone(utteranceId);
                    }

                    @Override
                    public void onError(String utteranceId, int errorCode) {
                        notifyJsTtsDone(utteranceId);
                    }
                });
                runOnUiThread(() -> {
                    if (pendingText != null) {
                        String text = pendingText;
                        String lang = pendingLang;
                        float rate = pendingRate;
                        float pitch = pendingPitch;
                        String id = pendingUtteranceId;
                        pendingText = null;
                        pendingUtteranceId = null;
                        speakNow(text, lang, rate, pitch, id);
                    }
                });
            }
        });

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebSettings webSettings = this.bridge.getWebView().getSettings();
            webSettings.setMediaPlaybackRequiresUserGesture(false);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                webSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            }
            this.bridge.getWebView().addJavascriptInterface(new AndroidTtsBridge(), "AndroidTTS");
            final WebChromeClient originalClient = this.bridge.getWebView().getWebChromeClient();
            this.bridge.getWebView().setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> request.grant(request.getResources()));
                }

                @Override
                public boolean onShowFileChooser(android.webkit.WebView webView,
                        android.webkit.ValueCallback<android.net.Uri[]> filePathCallback,
                        FileChooserParams fileChooserParams) {
                    if (originalClient != null) {
                        return originalClient.onShowFileChooser(webView, filePathCallback, fileChooserParams);
                    }
                    return super.onShowFileChooser(webView, filePathCallback, fileChooserParams);
                }
            });
        }
    }

    private void speakNow(String text, String lang, float rate, float pitch, String utteranceId) {
        if (textToSpeech == null || text == null || text.trim().isEmpty()) {
            notifyJsTtsDone(utteranceId);
            return;
        }
        Locale targetLocale = "en".equalsIgnoreCase(lang) ? Locale.US : Locale.SIMPLIFIED_CHINESE;
        int result = textToSpeech.setLanguage(targetLocale);
        if ((result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED)
                && !"en".equalsIgnoreCase(lang)) {
            result = textToSpeech.setLanguage(Locale.CHINESE);
        }
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            textToSpeech.setLanguage(Locale.getDefault());
        }
        float safeRate = Math.max(0.5f, Math.min(1.5f, rate));
        float safePitch = Math.max(0.5f, Math.min(1.5f, pitch));
        textToSpeech.setSpeechRate(safeRate);
        textToSpeech.setPitch(safePitch);
        String safeId = (utteranceId == null || utteranceId.isEmpty())
                ? "tts_" + System.currentTimeMillis()
                : utteranceId;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            textToSpeech.speak(text, TextToSpeech.QUEUE_FLUSH, null, safeId);
        } else {
            textToSpeech.speak(text, TextToSpeech.QUEUE_FLUSH, null);
        }
    }

    private void notifyJsTtsDone(String utteranceId) {
        if (utteranceId == null || utteranceId.isEmpty()) return;
        final String safeId = utteranceId.replaceAll("[^a-zA-Z0-9_-]", "");
        runOnUiThread(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().evaluateJavascript(
                        "window.__onAndroidTtsDone && window.__onAndroidTtsDone('" + safeId + "')",
                        null
                );
            }
        });
    }

    private class AndroidTtsBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public void speak(final String text, final String lang, final float rate, final float pitch, final String utteranceId) {
            runOnUiThread(() -> {
                if (ttsReady && textToSpeech != null) {
                    speakNow(text, lang, rate, pitch, utteranceId);
                } else {
                    pendingText = text;
                    pendingLang = lang;
                    pendingRate = rate;
                    pendingPitch = pitch;
                    pendingUtteranceId = utteranceId;
                }
            });
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                pendingText = null;
                pendingUtteranceId = null;
                if (textToSpeech != null) {
                    textToSpeech.stop();
                }
            });
        }
    }

    @Override
    public void onDestroy() {
        if (textToSpeech != null) {
            textToSpeech.stop();
            textToSpeech.shutdown();
            textToSpeech = null;
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemUI();
        }
    }

    private void hideSystemUI() {
        View decorView = getWindow().getDecorView();
        int flags = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN;
        decorView.setSystemUiVisibility(flags);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, patched, 'utf8');
  console.log('Patched MainActivity.java for fullscreen, keep-screen-on, mic access, autoplay, and native TTS.');
}

// 3. Copy custom launcher icons
const icon512 = path.join(root, 'public/icons/icon-512.png');
const icon192 = path.join(root, 'public/icons/icon-192.png');
const resDir = path.join(androidDir, 'app/src/main/res');
const mipmaps = [
  { dir: 'mipmap-xxxhdpi', src: icon512 },
  { dir: 'mipmap-xxhdpi', src: icon512 },
  { dir: 'mipmap-xhdpi', src: icon192 },
  { dir: 'mipmap-hdpi', src: icon192 },
  { dir: 'mipmap-mdpi', src: icon192 },
];
for (const m of mipmaps) {
  const targetDir = path.join(resDir, m.dir);
  if (fs.existsSync(targetDir) && fs.existsSync(m.src)) {
    fs.copyFileSync(m.src, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(m.src, path.join(targetDir, 'ic_launcher_round.png'));
  }
}
console.log('Copied custom PNG icons to Android mipmap directories.');
