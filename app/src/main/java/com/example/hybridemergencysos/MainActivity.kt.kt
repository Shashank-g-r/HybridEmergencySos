package com.yourname.hybridemergencysos

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.webkit.*
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private val PERMISSION_REQUEST_CODE = 100

    // Permissions required for the app
    private val permissions = arrayOf(
        Manifest.permission.ACCESS_FINE_LOCATION,
        Manifest.permission.ACCESS_COARSE_LOCATION,
        Manifest.permission.SEND_SMS,
        Manifest.permission.VIBRATE
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)

        configureWebView()

        if (checkPermissions()) {
            loadWebApp()
        } else {
            requestPermissions()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val webSettings = webView.settings

        // Enable JavaScript
        webSettings.javaScriptEnabled = true
        webSettings.domStorageEnabled = true
        webSettings.databaseEnabled = true

        // Enable location
        webSettings.setGeolocationEnabled(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN) {
            webSettings.allowUniversalAccessFromFileURLs = true
        }
        webSettings.allowFileAccess = true
        webSettings.allowContentAccess = true

        // Cache settings
        webSettings.cacheMode = WebSettings.LOAD_DEFAULT
        webSettings.setAppCacheEnabled(true)
        webSettings.setAppCachePath(cacheDir.path)

        // Add JavaScript interface
        webView.addJavascriptInterface(AndroidInterface(this), "Android")

        // Set WebView client
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url.toString()
                return handleExternalUrl(url)
            }

            @Deprecated("Deprecated in API 24")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                return handleExternalUrl(url ?: "")
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                injectAndroidFeatures()
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    showToast("Web error: ${error?.description}")
                }
            }
        }

        // Set Chrome client for better JavaScript dialogs
        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                callback?.invoke(origin, true, false)
            }

            override fun onJsAlert(
                view: WebView?,
                url: String?,
                message: String?,
                result: JsResult?
            ): Boolean {
                showToast(message ?: "")
                result?.confirm()
                return true
            }
        }
    }

    private fun handleExternalUrl(url: String): Boolean {
        return when {
            url.startsWith("sms:") -> {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                startActivity(intent)
                true
            }
            url.startsWith("tel:") -> {
                val intent = Intent(Intent.ACTION_DIAL, Uri.parse(url))
                startActivity(intent)
                true
            }
            url.startsWith("geo:") || url.contains("maps.google.com") -> {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                startActivity(intent)
                true
            }
            url.startsWith("file:///android_asset") -> {
                false // Handle internally
            }
            url.startsWith("http://") || url.startsWith("https://") -> {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                startActivity(intent)
                true
            }
            else -> false
        }
    }

    private fun injectAndroidFeatures() {
        val jsCode = """
            window.isAndroid = true;
            window.AndroidVersion = '${Build.VERSION.RELEASE}';
            console.log('Running on Android ${Build.VERSION.RELEASE}');
            
            // Override alert for better Android integration
            window.originalAlert = window.alert;
            window.alert = function(message) {
                Android.showToast(message);
                return true;
            };
        """.trimIndent()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            webView.evaluateJavascript(jsCode, null)
        } else {
            webView.loadUrl("javascript:$jsCode")
        }
    }

    private fun loadWebApp() {
        webView.loadUrl("file:///android_asset/www/login.html")
    }

    // Android Interface for JavaScript
    inner class AndroidInterface(private val context: Context) {
        @JavascriptInterface
        fun showToast(message: String) {
            runOnUiThread {
                Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
            }
        }

        @JavascriptInterface
        fun vibrate(duration: Int) {
            val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            if (vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(
                        VibrationEffect.createOneShot(
                            duration.toLong(),
                            VibrationEffect.DEFAULT_AMPLITUDE
                        )
                    )
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(duration.toLong())
                }
            }
        }

        @JavascriptInterface
        fun sendSMS(phoneNumber: String, message: String) {
            try {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse("sms:$phoneNumber"))
                intent.putExtra("sms_body", message)
                startActivity(intent)
            } catch (e: Exception) {
                showToast("Cannot send SMS: ${e.message}")
            }
        }

        @JavascriptInterface
        fun getLocation(): String {
            return "{\"platform\":\"Android\",\"sdk\":\"${Build.VERSION.SDK_INT}\"}"
        }

        @JavascriptInterface
        fun log(message: String) {
            android.util.Log.d("HybridEmergencySOS", message)
        }
    }

    // Permission handling
    private fun checkPermissions(): Boolean {
        return permissions.all { permission ->
            ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
        }
    }

    private fun requestPermissions() {
        ActivityCompat.requestPermissions(this, permissions, PERMISSION_REQUEST_CODE)
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)

        if (requestCode == PERMISSION_REQUEST_CODE) {
            val allGranted = grantResults.all { it == PackageManager.PERMISSION_GRANTED }

            if (allGranted) {
                loadWebApp()
                showToast("All permissions granted")
            } else {
                showToast("Some permissions were denied. App may have limited functionality.")
                loadWebApp() // Load anyway with limited features
            }
        }
    }

    // Handle back button
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    private fun showToast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }

    // Handle app lifecycle
    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onPause() {
        super.onPause()
        webView.onPause()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}