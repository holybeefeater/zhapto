package app.zhapto.android

import android.app.Activity
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Bundle

/** Asks Android's own screen-capture consent, then hands it to the bubble. Android shows this prompt every session. */
class CaptureConsentActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val mpm = getSystemService(MediaProjectionManager::class.java)
        @Suppress("DEPRECATION")
        startActivityForResult(mpm.createScreenCaptureIntent(), REQ)
    }

    @Deprecated("Activity result API without androidx")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ && resultCode == RESULT_OK && data != null) {
            startForegroundService(Intent(this, BubbleService::class.java)
                .putExtra(BubbleService.EXTRA_CODE, resultCode).putExtra(BubbleService.EXTRA_DATA, data))
        }
        finish()
    }

    companion object { private const val REQ = 41 }
}
