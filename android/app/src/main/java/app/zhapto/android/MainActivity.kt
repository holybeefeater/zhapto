package app.zhapto.android

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import android.widget.LinearLayout
import android.widget.ScrollView

/** Home: three ways to check an app's screens against the 13 CCPA dark patterns. */
class MainActivity : Activity() {
    private lateinit var root: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        root = Ui.column(this, 22)
        setContentView(ScrollView(this).apply { addView(root) })
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1)
    }

    override fun onResume() {
        super.onResume()
        render()
    }

    private fun render() {
        root.removeAllViews()
        root.addView(Ui.title(this, "Zhapto", 34f))
        root.addView(Ui.body(this, "Checks the shopping app on your screen against the 13 dark patterns in the CCPA Guidelines, 2023. Everything is read on this phone; the app has no internet permission.", dim = true))

        root.addView(Ui.rule(this))
        root.addView(Ui.label(this, "01 · Check this screen"))
        root.addView(Ui.body(this, "A small Z floats over Zepto, Blinkit or any app. Tap it on the product, the cart and the bill: each tap reads that screen and adds it to one check."))
        if (BubbleService.running) {
            root.addView(Ui.button(this, "Stop the bubble", primary = false) { stopService(Intent(this, BubbleService::class.java)); render() })
        } else {
            root.addView(Ui.button(this, "Start the bubble", primary = true) { startBubble() })
        }

        if (BuildConfig.FLAVOR == "lite") {
            root.addView(Ui.rule(this))
            root.addView(Ui.label(this, "02 · Live reader"))
            root.addView(Ui.body(this, "Not in this download. Android blocks downloaded apps that use the accessibility permission it needs, so the live reader will come with the Google Play version.", dim = true))
        } else {
        root.addView(Ui.rule(this))
        root.addView(Ui.label(this, "02 · Live reader"))
        val on = liveReaderOn()
        root.addView(Ui.body(this, if (on) "On. While Zepto, Blinkit, Swiggy Instamart, BigBasket or BookMyShow is open, a chip shows what Zhapto found. Tap it for the full check."
            else "Reads the text of those five apps as you shop, with no screenshots, and shows a live count. Off until you turn it on."))
        root.addView(Ui.button(this, if (on) "Turn it off in Accessibility settings" else "Read what it does, then turn it on", primary = !on) {
            if (on) startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) else startActivity(Intent(this, DisclosureActivity::class.java))
        })
        }

        root.addView(Ui.rule(this))
        root.addView(Ui.label(this, "03 · Share screenshots"))
        root.addView(Ui.body(this, "Took screenshots already? Share them from the gallery and pick “Check with Zhapto”. Add the product page and the bill to compare the fees."))
        if (Pending.screens.isNotEmpty()) root.addView(Ui.button(this, "Open the last check (${Pending.screens.size} screens)", primary = false) {
            startActivity(Intent(this, ResultActivity::class.java))
        })

        root.addView(Ui.rule(this))
        root.addView(Ui.body(this, "Zhapto flags; it does not accuse. Each result says Found, Check this or Not seen, and what was checked. Technical evidence, not a legal finding.", dim = true))
    }

    private fun startBubble() {
        if (!Settings.canDrawOverlays(this)) {
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            return
        }
        startActivity(Intent(this, CaptureConsentActivity::class.java))
    }

    private fun liveReaderOn(): Boolean {
        if (BuildConfig.FLAVOR == "lite") return false
        val am = getSystemService(AccessibilityManager::class.java)
        val me = ComponentName(this, LiveReaderService::class.java).flattenToString()
        return am.getEnabledAccessibilityServiceList(android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            .any { it.id.equals(me, ignoreCase = true) || it.resolveInfo.serviceInfo.name == LiveReaderService::class.java.name }
    }
}
