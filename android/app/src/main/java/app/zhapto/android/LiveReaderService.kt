package app.zhapto.android

import android.accessibilityservice.AccessibilityService
import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.webkit.WebView
import android.widget.TextView

/**
 * Live reader. In the five allowed shopping apps it reads the visible text from the accessibility tree (exact text,
 * no OCR), keeps the last few distinct screens in memory, runs the same checks as the website and shows a chip with
 * the counts. In every other app it reads nothing and hides the chip.
 */
class LiveReaderService : AccessibilityService() {
    private val main = Handler(Looper.getMainLooper())
    private var chip: TextView? = null
    private var core: WebView? = null
    private var coreReady = false
    private val screens = mutableListOf<ScreenRead>()
    private var currentPkg: String? = null
    private val pending = Runnable { readNow() }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onServiceConnected() {
        core = WebView(this).apply {
            settings.javaScriptEnabled = true
            webViewClient = object : android.webkit.WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) { coreReady = true }
            }
            loadDataWithBaseURL("file:///android_asset/", "<script src=\"zhapto-core.js\"></script>", "text/html", "utf-8", null)
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString() ?: return
        if (pkg == packageName) return
        if (pkg !in ALLOWED) {
            // another app is in front: read nothing, hide the chip
            if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) { currentPkg = null; hideChip() }
            return
        }
        if (pkg != currentPkg) { currentPkg = pkg; screens.clear() }
        main.removeCallbacks(pending)
        main.postDelayed(pending, 1200)
    }

    private fun readNow() {
        val root = rootInActiveWindow ?: return
        val pkg = root.packageName?.toString() ?: return
        if (pkg !in ALLOWED) return
        val pieces = mutableListOf<ScreenText.Piece>()
        collect(root, pieces, 0)
        if (pieces.isEmpty()) return
        val s = ScreenText.read(NAMES[pkg] ?: pkg, pieces)
        if (screens.lastOrNull()?.text == s.text) return
        screens.add(s)
        while (screens.size > Pending.MAX) screens.removeAt(0)
        summarise()
    }

    private fun collect(n: AccessibilityNodeInfo, out: MutableList<ScreenText.Piece>, depth: Int) {
        if (depth > 40 || !n.isVisibleToUser) return
        if (n.isPassword) return
        val t = (n.text ?: n.contentDescription)?.toString()
        // text nodes, and leaf nodes that only carry a description (icons with a label)
        if (t != null && t.isNotBlank() && (n.text != null || n.childCount == 0)) {
            val r = Rect(); n.getBoundsInScreen(r)
            if (r.height() > 0) out.add(ScreenText.Piece(t, r.left, r.top, r.right, r.bottom))
        }
        for (i in 0 until n.childCount) n.getChild(i)?.let { collect(it, out, depth + 1) }
    }

    private fun summarise() {
        val c = core ?: return
        if (!coreReady) { main.postDelayed({ summarise() }, 500); return }
        val js = "(function(s){var a=ZhaptoCore.analyse(s);var f=0,k=0;a.checklist.forEach(function(r){if(r.status==='found')f++;if(r.status==='check')k++;});" +
            "return f+'|'+k;})(${ScreenText.toJson(screens)})"
        c.evaluateJavascript(js) { v ->
            val parts = v.trim('"').split("|")
            val found = parts.getOrNull(0)?.toIntOrNull() ?: 0
            val check = parts.getOrNull(1)?.toIntOrNull() ?: 0
            showChip(found, check)
        }
    }

    @SuppressLint("SetTextI18n")
    private fun showChip(found: Int, check: Int) {
        val wm = getSystemService(WindowManager::class.java)
        val v = chip ?: TextView(this).apply {
            textSize = 13f; setTextColor(0xFFFFFFFF.toInt()); setBackgroundResource(R.drawable.bubble)
            setPadding(Ui.dp(context, 12), Ui.dp(context, 8), Ui.dp(context, 12), Ui.dp(context, 8))
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            setOnClickListener {
                Pending.replaceAll(screens)
                startActivity(Intent(this@LiveReaderService, ResultActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT)
                .apply { gravity = Gravity.TOP or Gravity.END; x = Ui.dp(context, 10); y = Ui.dp(context, 90) }
            wm.addView(this, lp)
            chip = this
        }
        v.text = "Z  $found found · $check to check"
        v.visibility = View.VISIBLE
    }

    private fun hideChip() { chip?.visibility = View.GONE }

    override fun onInterrupt() {}

    override fun onDestroy() {
        chip?.let { runCatching { getSystemService(WindowManager::class.java).removeView(it) } }
        core?.destroy()
        super.onDestroy()
    }

    companion object {
        val NAMES = mapOf(
            "com.zeptoconsumerapp" to "Zepto", "com.grofers.customerapp" to "Blinkit", "in.swiggy.android" to "Swiggy",
            "com.bigbasket.mobileapp" to "BigBasket", "com.bt.bms" to "BookMyShow",
        )
        val ALLOWED = NAMES.keys
    }
}
