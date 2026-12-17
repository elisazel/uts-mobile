package id.ac.unsia.uangkos

import android.annotation.SuppressLint
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.net.Uri
import android.view.View
import android.webkit.*
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Button
import id.ac.unsia.uangkos.notifications.BankNotificationListener
import java.io.ByteArrayInputStream

class MainActivity:Activity() {
    private lateinit var webView:WebView
    private lateinit var bridge:NativeBridge
    private var receiverRegistered=false
    private val receiver=object:BroadcastReceiver(){override fun onReceive(context:Context?,intent:Intent?){refreshState()}}
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState:Bundle?) {
        super.onCreate(savedInstanceState)
        val version=try {WebView.getCurrentWebViewPackage()?.versionName}catch(_:Exception){null}
        if(!WebViewCompatibility.supported(version)){showWebViewUpdate();return}
        val container=FrameLayout(this).apply {
            setBackgroundColor(0xfff6f7f2.toInt())
            setOnApplyWindowInsetsListener { view,insets->
                @Suppress("DEPRECATION")
                view.setPadding(insets.systemWindowInsetLeft,insets.systemWindowInsetTop,insets.systemWindowInsetRight,insets.systemWindowInsetBottom)
                insets
            }
        }
        webView=WebView(this)
        container.addView(webView,FrameLayout.LayoutParams(-1,-1));setContentView(container)
        bridge=NativeBridge(this,(application as UangKosApp).repository)
        webView.settings.apply {
            javaScriptEnabled=true;domStorageEnabled=false
            allowFileAccess=false;allowContentAccess=false
            mixedContentMode=WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically=false;setSupportMultipleWindows(false)
            setGeolocationEnabled(false);cacheMode=WebSettings.LOAD_NO_CACHE
        }
        CookieManager.getInstance().setAcceptCookie(false)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        webView.addJavascriptInterface(bridge,"UangKosAndroid")
        webView.webViewClient=object:WebViewClient() {
            override fun shouldOverrideUrlLoading(view:WebView?,request:WebResourceRequest?):Boolean {
                val uri=request?.url?:return true
                return uri.scheme!="https"||uri.host!="app.uangkos.local"||uri.path!="/index.html"
            }
            override fun shouldInterceptRequest(view:WebView?,request:WebResourceRequest?):WebResourceResponse {
                val uri=request?.url
                val filename=uri?.path?.removePrefix("/")
                val allowed=setOf("index.html","styles.css","app.mjs","core.mjs","storage.mjs","notifications.mjs","icons.mjs")
                if(uri==null||uri.scheme!="https"||uri.host!="app.uangkos.local"||filename==null||filename !in allowed)return blocked()
                return try {
                    val mime=when(filename?.substringAfterLast('.')){"html"->"text/html";"css"->"text/css";else->"text/javascript"}
                    val headers=mapOf("Content-Security-Policy" to "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'","Cache-Control" to "no-store","X-Content-Type-Options" to "nosniff")
                    WebResourceResponse(mime,"UTF-8",200,"OK",headers,assets.open("web/$filename"))
                }catch(_:Exception){blocked()}
            }
            override fun onPageFinished(view:WebView?,url:String?){refreshState()}
        }
        val filter=IntentFilter(BankNotificationListener.ACTION_CHANGED)
        if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,filter,Context.RECEIVER_NOT_EXPORTED)
        else {
            @Suppress("DEPRECATION")
            @SuppressLint("UnspecifiedRegisterReceiverFlag")
            registerReceiver(receiver,filter)
        }
        receiverRegistered=true
        webView.loadUrl("https://app.uangkos.local/index.html")
        container.requestApplyInsets()
    }
    private fun showWebViewUpdate() {
        val layout=LinearLayout(this).apply {orientation=LinearLayout.VERTICAL;setPadding(48,96,48,48)}
        layout.addView(TextView(this).apply {text="Perbarui Android System WebView";textSize=24f})
        layout.addView(TextView(this).apply {text="UangKos memerlukan WebView versi ${WebViewCompatibility.MINIMUM_MAJOR} atau lebih baru. Perbarui Android System WebView atau Chrome, lalu buka kembali aplikasi. Catatan lokal tidak dihapus.";textSize=16f;setPadding(0,24,0,32)})
        layout.addView(Button(this).apply {text="Buka halaman pembaruan";setOnClickListener {try {startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("market://details?id=com.google.android.webview")))}catch(_:Exception){startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview")))}}})
        setContentView(layout)
    }
    private fun blocked()=WebResourceResponse("text/plain","UTF-8",403,"Blocked",emptyMap(),ByteArrayInputStream(ByteArray(0)))
    private fun refreshState(){if(::webView.isInitialized)webView.post {webView.evaluateJavascript("window.dispatchEvent(new Event('uangkos:resume'))",null)}}
    override fun onResume(){super.onResume();refreshState()}
    @Deprecated("Uses bundled WebView history")
    override fun onBackPressed(){
        if(!::webView.isInitialized){@Suppress("DEPRECATION") super.onBackPressed();return}
        webView.evaluateJavascript("Boolean(document.querySelector('dialog[open]'))") {isOpen->
            if(isOpen=="true")webView.evaluateJavascript("document.querySelector('dialog[open]').close()",null)
            else if(webView.canGoBack())webView.goBack() else { @Suppress("DEPRECATION") super.onBackPressed() }
        }
    }
    override fun onDestroy(){if(receiverRegistered)unregisterReceiver(receiver);if(::bridge.isInitialized)bridge.close();if(::webView.isInitialized){webView.removeJavascriptInterface("UangKosAndroid");webView.destroy()};super.onDestroy()}
}
