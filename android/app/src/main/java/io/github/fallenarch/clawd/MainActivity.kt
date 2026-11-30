package io.github.fallenarch.clawd

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.window.OnBackInvokedDispatcher
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import java.util.concurrent.Executors

/**
 * A thin native shell around the game. The whole game ships as one offline file
 * (assets/clawd.html, built by the Gradle web task from ../src). The shell adds what
 * a browser tab normally provides: immersive fullscreen, back-button handling,
 * motion sensors and a way to save photos to the gallery.
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private val ioExecutor = Executors.newSingleThreadExecutor()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        setContentView(webView)
        webView.setBackgroundColor(Color.BLACK)

        enterImmersiveMode()
        setCutoutMode()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            textZoom = 100 // keep the layout stable regardless of the system font size
        }
        webView.isHorizontalScrollBarEnabled = false
        webView.isVerticalScrollBarEnabled = false
        webView.overScrollMode = View.OVER_SCROLL_NEVER

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                // The only link in the game points at GitHub — open it in a browser.
                val url = request.url
                if (url.scheme == "http" || url.scheme == "https") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, url))
                    } catch (_: Exception) {}
                    return true
                }
                return false
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            // Not used by the game today (no camera or mic), but grants sensors/autoplay
            // style requests should the game ever ask for them.
            override fun onPermissionRequest(request: PermissionRequest) {
                request.grant(request.resources)
            }
        }

        webView.addJavascriptInterface(PhotoBridge(), "ClawdAndroid")
        webView.loadUrl("file:///android_asset/clawd.html")

        // Android 13+ drives back through the dispatcher; the legacy override below
        // is only reached on API 29-32.
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT
            ) { handleBack() }
        }
    }

    // ---- Back button ------------------------------------------------------------

    /**
     * The game handles Escape for closing the photo modal, sheets and photo mode
     * (src/ui.js onEscape). This snippet asks the page whether anything of the sort
     * is open, closes it if so, and reports back; if nothing was open, the app
     * moves to the background instead of finishing.
     */
    private fun handleBack() {
        webView.evaluateJavascript(ESCAPE_JS) { result ->
            if (result == "\"0\"") moveTaskToBack(true)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        handleBack()
    }

    // ---- Fullscreen -------------------------------------------------------------

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enterImmersiveMode()
    }

    private fun enterImmersiveMode() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.apply {
                systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsets.Type.systemBars())
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility =
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        }
    }

    private fun setCutoutMode() {
        window.attributes = window.attributes.apply {
            layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
    }

    // ---- Photo saving -----------------------------------------------------------

    private inner class PhotoBridge {
        @JavascriptInterface
        fun savePhoto(dataUrl: String, filename: String) {
            ioExecutor.execute {
                val saved = saveDataUrlToGallery(dataUrl, filename)
                runOnUiThread {
                    val message =
                        if (saved) "Saved to Pictures/Clawd" else "Could not save photo"
                    Toast.makeText(this@MainActivity, message, Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    /** Writes a data: URL into MediaStore under Pictures/Clawd. Needs no permission on API 29+. */
    private fun saveDataUrlToGallery(dataUrl: String, filename: String): Boolean {
        val marker = "base64,"
        val base64 = dataUrl.substringAfter(marker, "")
        if (base64.isEmpty()) return false
        return try {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            val resolver = contentResolver
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, filename)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Clawd")
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                ?: return false
            resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: return false
            values.clear()
            values.put(MediaStore.Images.Media.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            true
        } catch (_: Exception) {
            false
        }
    }

    override fun onDestroy() {
        ioExecutor.shutdown()
        webView.destroy()
        super.onDestroy()
    }
}

private const val ESCAPE_JS = """
    (function () {
      var modal = document.getElementById('modal');
      var modalOpen = modal && modal.classList.contains('show');
      var sheetOpen = document.getElementById('scrim').classList.contains('show');
      var photoMode = document.body.classList.contains('photo');
      if (modalOpen || sheetOpen || photoMode) {
        // bubbles: the game listens for keydown on window, and a synthetic
        // KeyboardEvent does not bubble unless asked to.
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return '1';
      }
      return '0';
    })()
"""
