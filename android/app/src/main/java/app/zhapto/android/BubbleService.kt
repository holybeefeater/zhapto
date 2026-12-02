package app.zhapto.android

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import kotlin.math.abs

/**
 * The floating "Z". Tapping it hides the bubble, grabs the current screen from the capture the person consented to,
 * reads it on the phone and adds it to the current check. Frames are never stored or sent; only the text is kept,
 * in memory, until the person clears the check.
 */
class BubbleService : Service() {
    private lateinit var wm: WindowManager
    private var bubble: TextView? = null
    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    @Volatile private var latest: Image? = null
    private val main = Handler(Looper.getMainLooper())
    private var width = 0
    private var height = 0

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopSelf(); return START_NOT_STICKY }
        startInForeground()
        val code = intent?.getIntExtra(EXTRA_CODE, 0) ?: 0
        @Suppress("DEPRECATION")
        val data: Intent? = if (Build.VERSION.SDK_INT >= 33) intent?.getParcelableExtra(EXTRA_DATA, Intent::class.java) else intent?.getParcelableExtra(EXTRA_DATA)
        if (data == null || projection != null) return START_NOT_STICKY
        val mpm = getSystemService(MediaProjectionManager::class.java)
        projection = mpm.getMediaProjection(code, data)?.also { p ->
            p.registerCallback(object : MediaProjection.Callback() {
                override fun onStop() { main.post { stopSelf() } }
            }, main)
            startCapture(p)
        }
        showBubble()
        running = true
        return START_NOT_STICKY
    }

    // Lint misreads the lite flavour's manifest overlay; the merged manifest declares foregroundServiceType="mediaProjection"
    // (checked with `aapt2 dump xmltree` on both APKs).
    @SuppressLint("ForegroundServiceType")
    private fun startInForeground() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.bubble_channel), NotificationManager.IMPORTANCE_LOW))
        val stop = PendingIntent.getService(this, 0, Intent(this, BubbleService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_zhapto)
            .setContentTitle("Zhapto bubble is on")
            .setContentText("Tap the Z over any app to check that screen. Nothing leaves the phone.")
            .addAction(Notification.Action.Builder(null, "Stop", stop).build())
            .setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        else startForeground(NOTE_ID, n)
    }

    @SuppressLint("WrongConstant")
    private fun startCapture(p: MediaProjection) {
        wm = getSystemService(WindowManager::class.java)
        val bounds = if (Build.VERSION.SDK_INT >= 30) wm.maximumWindowMetrics.bounds else null
        width = bounds?.width() ?: resources.displayMetrics.widthPixels
        height = bounds?.height() ?: resources.displayMetrics.heightPixels
        val r = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        // keep only the newest frame; the producer always has a free buffer
        r.setOnImageAvailableListener({ ir ->
            val img = try { ir.acquireLatestImage() } catch (e: IllegalStateException) { null } ?: return@setOnImageAvailableListener
            synchronized(this) { latest?.close(); latest = img }
        }, main)
        reader = r
        display = p.createVirtualDisplay("zhapto-capture", width, height, resources.displayMetrics.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, r.surface, null, main)
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun showBubble() {
        if (bubble != null) return
        wm = getSystemService(WindowManager::class.java)
        val size = Ui.dp(this, 58)
        val lp = WindowManager.LayoutParams(size, size, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT).apply {
            gravity = Gravity.TOP or Gravity.START; x = Ui.dp(this@BubbleService, 12); y = resources.displayMetrics.heightPixels / 3
        }
        val v = TextView(this).apply {
            text = "Z"; textSize = 24f; setTextColor(0xFFFFFFFF.toInt()); gravity = Gravity.CENTER
            typeface = android.graphics.Typeface.create("sans-serif-black", android.graphics.Typeface.BOLD)
            setBackgroundResource(R.drawable.bubble)
            contentDescription = "Check this screen with Zhapto"
        }
        var downX = 0f; var downY = 0f; var startX = 0; var startY = 0
        v.setOnTouchListener { _, e ->
            when (e.action) {
                MotionEvent.ACTION_DOWN -> { downX = e.rawX; downY = e.rawY; startX = lp.x; startY = lp.y; true }
                MotionEvent.ACTION_MOVE -> { lp.x = startX + (e.rawX - downX).toInt(); lp.y = startY + (e.rawY - downY).toInt(); wm.updateViewLayout(v, lp); true }
                MotionEvent.ACTION_UP -> { if (abs(e.rawX - downX) < 12 && abs(e.rawY - downY) < 12) capture(); true }
                else -> false
            }
        }
        wm.addView(v, lp)
        bubble = v
    }

    /** Hide the bubble, wait for a clean frame, read it, show the check. */
    private fun capture() {
        val b = bubble ?: return
        b.visibility = View.INVISIBLE
        main.postDelayed({
            val bmp = synchronized(this) { latest?.let { toBitmap(it) } }
            b.visibility = View.VISIBLE
            if (bmp == null) return@postDelayed
            b.text = "…"
            Ocr.read(bmp, "screen-${Pending.screens.size + 1}") { s ->
                b.text = "Z"
                if (s != null) Pending.add(s)
                startActivity(Intent(this, ResultActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
            }
        }, 350)
    }

    private fun toBitmap(img: Image): Bitmap {
        val plane = img.planes[0]
        val rowPadding = plane.rowStride - plane.pixelStride * img.width
        val full = Bitmap.createBitmap(img.width + rowPadding / plane.pixelStride, img.height, Bitmap.Config.ARGB_8888)
        plane.buffer.rewind()
        full.copyPixelsFromBuffer(plane.buffer)
        return Bitmap.createBitmap(full, 0, 0, img.width, img.height)
    }

    override fun onDestroy() {
        running = false
        bubble?.let { runCatching { wm.removeView(it) } }
        bubble = null
        synchronized(this) { latest?.close(); latest = null }
        display?.release(); reader?.close(); projection?.stop()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_CODE = "code"
        const val EXTRA_DATA = "data"
        private const val ACTION_STOP = "app.zhapto.android.STOP_BUBBLE"
        private const val CHANNEL = "bubble"
        private const val NOTE_ID = 7
        @Volatile var running = false
    }
}
