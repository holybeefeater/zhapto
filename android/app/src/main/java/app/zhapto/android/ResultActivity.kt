package app.zhapto.android

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView

/** The full check: the shared website engine runs in a local WebView over the screens read on this phone. */
class ResultActivity : Activity() {
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.allowContentAccess = false
        web.addJavascriptInterface(Bridge(), "ZhaptoApp")
        setContentView(web)
        web.loadUrl("file:///android_asset/result.html")
    }

    inner class Bridge {
        @JavascriptInterface fun screensJson(): String = ScreenText.toJson(Pending.screens)

        @JavascriptInterface fun share(subject: String, text: String) {
            val send = Intent(Intent.ACTION_SEND).setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, subject).putExtra(Intent.EXTRA_TEXT, text)
            startActivity(Intent.createChooser(send, subject))
        }

        @JavascriptInterface fun clear() {
            Pending.screens.clear()
            runOnUiThread { finish() }
        }
    }
}
