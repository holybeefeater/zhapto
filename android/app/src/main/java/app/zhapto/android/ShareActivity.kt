package app.zhapto.android

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore

/** "Check with Zhapto" in the share sheet: reads each shared screenshot on the phone, then opens the check. */
class ShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val col = Ui.column(this, 24)
        col.addView(Ui.title(this, "Reading"))
        col.addView(Ui.body(this, "Reading your screenshots on this phone…", dim = true))
        setContentView(col)

        val uris = sharedUris()
        if (uris.isEmpty()) { finish(); return }
        val screens = mutableListOf<ScreenRead>()
        fun next(i: Int) {
            if (i >= uris.size) {
                Pending.replaceAll(screens)
                startActivity(Intent(this, ResultActivity::class.java))
                finish()
                return
            }
            val bmp = decode(uris[i])
            if (bmp == null) { next(i + 1); return }
            Ocr.read(bmp, "screenshot-${i + 1}") { s -> if (s != null) screens.add(s); next(i + 1) }
        }
        next(0)
    }

    @Suppress("DEPRECATION")
    private fun sharedUris(): List<Uri> = when (intent?.action) {
        Intent.ACTION_SEND -> listOfNotNull(
            if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else intent.getParcelableExtra(Intent.EXTRA_STREAM)
        )
        Intent.ACTION_SEND_MULTIPLE ->
            (if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) else intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)) ?: emptyList()
        else -> emptyList()
    }.take(Pending.MAX)

    @Suppress("DEPRECATION")
    private fun decode(uri: Uri): Bitmap? = try {
        if (Build.VERSION.SDK_INT >= 28) ImageDecoder.decodeBitmap(ImageDecoder.createSource(contentResolver, uri)) { d, _, _ ->
            d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        } else MediaStore.Images.Media.getBitmap(contentResolver, uri)
    } catch (e: Exception) { null }
}
