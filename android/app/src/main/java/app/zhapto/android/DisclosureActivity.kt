package app.zhapto.android

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.ScrollView

/**
 * Prominent disclosure shown before the live reader can be turned on (Google Play's AccessibilityService policy):
 * what it reads, where, what it never does, and how to switch it off. Nothing is enabled from here; the person
 * turns the service on themselves in Android's Accessibility settings.
 */
class DisclosureActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val col = Ui.column(this, 22)
        col.addView(Ui.title(this, "Before you turn on the live reader", 26f))
        col.addView(Ui.label(this, "What it reads"))
        col.addView(Ui.body(this, "The text on screen in five shopping apps only: Zepto, Blinkit, Swiggy Instamart, BigBasket and BookMyShow. It uses Android's accessibility service to read that text, so it can check prices, fees, ticked add-ons and button wording against the 13 dark patterns in the CCPA Guidelines, 2023."))
        col.addView(Ui.label(this, "What it never does"))
        col.addView(Ui.body(this, "It does not read any other app, your messages, passwords or OTPs. It never taps, types or buys anything for you. It does not store screens: the text stays in memory until you clear the check. The app has no internet permission, so nothing can be sent anywhere."))
        col.addView(Ui.label(this, "How to stop it"))
        col.addView(Ui.body(this, "Turn off “Zhapto live reader” in Settings › Accessibility at any time, or uninstall the app."))
        col.addView(Ui.label(this, "Why an accessibility service"))
        col.addView(Ui.body(this, "Shopping apps show prices inside the app, where no browser extension can look. This is the only way to read them live without taking screenshots. Zhapto is not an accessibility tool for people with disabilities, and says so to Google Play.", dim = true))
        col.addView(Ui.button(this, "I agree: open Accessibility settings", primary = true) {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); finish()
        })
        col.addView(Ui.button(this, "No thanks", primary = false) { finish() })
        setContentView(ScrollView(this).apply { addView(col) })
    }
}
