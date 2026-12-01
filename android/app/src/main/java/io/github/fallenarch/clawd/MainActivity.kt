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
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import java.io.BufferedWriter
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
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

    // Debug log state. Appends happen on the io thread only; the lock guards the
    // writer against a stop arriving while a batch is being written.
    private val logLock = Any()
    private val logTime = SimpleDateFormat("HH:mm:ss.SSS", Locale.US)
    private var logWriter: BufferedWriter? = null
    private var logPath = ""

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
            // The update check calls the GitHub API from this file:// page. Treat
            // the bundled (never remote) local content as able to read web
            // responses, so the request is not blocked as cross-origin.
            allowUniversalAccessFromFileURLs = true
        }
        webView.isHorizontalScrollBarEnabled = false
        webView.isVerticalScrollBarEnabled = false
        webView.overScrollMode = View.OVER_SCROLL_NEVER

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                // The links in the game point at GitHub — open them in a browser.
                if (request.url.scheme == "http" || request.url.scheme == "https") {
                    openExternally(request.url.toString())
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

            // Console output is part of the debug log; page-level JS also forwards
            // its own batches, but this catches anything that escapes the patch.
            override fun onConsoleMessage(message: ConsoleMessage): Boolean {
                appendAsync(
                    "CONSOLE/${message.messageLevel()}",
                    "${message.message()} (${message.sourceId()}:${message.lineNumber()})",
                )
                return true
            }
        }

        webView.addJavascriptInterface(NativeBridge(), "ClawdAndroid")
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

    /** Opens an http(s) link outside the WebView. Nothing else is accepted. */
    private fun openExternally(raw: String) {
        val uri = try {
            Uri.parse(raw)
        } catch (_: Exception) {
            return
        }
        if (uri.scheme != "http" && uri.scheme != "https") return
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: Exception) {
            // No browser installed: the click simply does nothing.
        }
    }

    private inner class NativeBridge {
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

        // ---- Links ----------------------------------------------------------------

        /** Called for the update pill: a WebView target=_blank is not guaranteed. */
        @JavascriptInterface
        fun openUrl(url: String) {
            runOnUiThread { openExternally(url) }
        }

        // ---- Home-screen widget ---------------------------------------------------

        @JavascriptInterface
        fun updateWidget(mood: String, happy: Int, level: Int, days: Int) {
            val context = applicationContext
            try {
                ioExecutor.execute {
                    ClawdWidget.storeAndUpdate(context, mood, happy, level, days)
                }
            } catch (_: Exception) {
                // The executor is shut down once the activity is destroyed.
            }
        }

        // ---- Debug log ------------------------------------------------------------

        @JavascriptInterface
        fun startLog() {
            ioExecutor.execute {
                val path = openLog()
                runOnUiThread {
                    val message =
                        if (path != null) "Logging to $path" else "Could not start logging"
                    Toast.makeText(this@MainActivity, message, Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun log(lines: String) = appendAsync("JS", lines)

        @JavascriptInterface
        fun stopLog() {
            ioExecutor.execute {
                finishLog()
                runOnUiThread {
                    val message =
                        if (logPath.isNotEmpty()) "Log saved to $logPath" else "Log stopped"
                    Toast.makeText(this@MainActivity, message, Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    // ---- Debug log --------------------------------------------------------------

    /**
     * Opens a new log under Download/ClawdLogs through MediaStore (no permission on
     * API 29+), falling back to the app's own external files dir if the insert fails.
     */
    private fun openLog(): String? {
        finishLog()
        val stamp = SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date())
        val name = "clawd-$stamp.log"
        var writer: BufferedWriter? = null
        var path = ""
        try {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name)
                put(MediaStore.Downloads.MIME_TYPE, "text/plain")
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/ClawdLogs")
            }
            val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            if (uri != null) writer = contentResolver.openOutputStream(uri)?.bufferedWriter()
            path = "/storage/emulated/0/Download/ClawdLogs/$name"
        } catch (_: Exception) {
            writer = null
        }
        if (writer == null) {
            val dir = getExternalFilesDir("logs") ?: File(filesDir, "logs")
            dir.mkdirs()
            val file = File(dir, name)
            writer = file.bufferedWriter()
            path = file.absolutePath
        }
        synchronized(logLock) {
            logWriter = writer
            logPath = path
            try {
                logWriter?.apply {
                    write("Clawd debug log — $stamp\n")
                    write("package $packageName ${versionName()}\n")
                    write("device ${Build.MANUFACTURER} ${Build.MODEL} (${Build.DEVICE})\n")
                    write("android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})\n\n")
                    flush()
                }
            } catch (_: Exception) {
                logWriter = null
            }
        }
        return if (logWriter != null) path else null
    }

    private fun versionName(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
    } catch (_: Exception) {
        "?"
    }

    private fun appendAsync(tag: String, text: String) {
        try {
            ioExecutor.execute { append(tag, text) }
        } catch (_: Exception) {
            // The executor is shut down once the activity is destroyed.
        }
    }

    /** Writes a (possibly multi-line) batch; called on the io thread. */
    private fun append(tag: String, text: String) {
        synchronized(logLock) {
            val writer = logWriter ?: return
            try {
                val stamp = logTime.format(Date())
                for (line in text.lineSequence()) {
                    writer.write("$stamp $tag $line")
                    writer.newLine()
                }
                writer.flush()
            } catch (_: Exception) {
                try {
                    writer.close()
                } catch (_: Exception) {}
                logWriter = null
            }
        }
    }

    private fun finishLog() {
        synchronized(logLock) {
            try {
                logWriter?.flush()
                logWriter?.close()
            } catch (_: Exception) {}
            logWriter = null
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

    override fun onResume() {
        super.onResume()
        appendAsync("APP", "onResume")
    }

    override fun onPause() {
        appendAsync("APP", "onPause")
        super.onPause()
    }

    override fun onDestroy() {
        ioExecutor.execute {
            append("APP", "onDestroy")
            finishLog()
        }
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
