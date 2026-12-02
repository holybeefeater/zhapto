package app.zhapto.android

import android.content.Context
import android.graphics.Typeface
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/** Small view builders in the Zhapto look: ink on gallery white, square corners, one red accent. */
object Ui {
    const val INK = 0xFF0B0B0C.toInt()
    const val DIM = 0xFF55554F.toInt()
    const val RISO = 0xFFFF3B1F.toInt()

    fun dp(c: Context, v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), c.resources.displayMetrics).toInt()

    fun column(c: Context, pad: Int = 20) = LinearLayout(c).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(c, pad), dp(c, pad), dp(c, pad), dp(c, pad))
    }

    fun title(c: Context, s: String, size: Float = 28f) = TextView(c).apply {
        text = s.uppercase(); textSize = size; setTextColor(INK)
        typeface = Typeface.create("sans-serif-black", Typeface.BOLD); letterSpacing = -0.02f
        setPadding(0, 0, 0, dp(c, 8))
    }

    fun body(c: Context, s: CharSequence, dim: Boolean = false) = TextView(c).apply {
        text = s; textSize = 15f; setTextColor(if (dim) DIM else INK); setLineSpacing(0f, 1.25f)
        setPadding(0, 0, 0, dp(c, 10))
    }

    fun label(c: Context, s: String) = TextView(c).apply {
        text = s.uppercase(); textSize = 11f; setTextColor(DIM); typeface = Typeface.MONOSPACE; letterSpacing = 0.08f
        setPadding(0, dp(c, 18), 0, dp(c, 6))
    }

    fun button(c: Context, s: String, primary: Boolean, onClick: (View) -> Unit) = Button(c).apply {
        text = s; isAllCaps = false; textSize = 15f; typeface = Typeface.DEFAULT_BOLD
        setTextColor(if (primary) 0xFFFFFFFF.toInt() else INK)
        setBackgroundResource(if (primary) R.drawable.btn_ink else R.drawable.btn_line)
        stateListAnimator = null; gravity = Gravity.CENTER
        minHeight = dp(c, 52)
        setOnClickListener(onClick)
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(c, 8) }
    }

    fun rule(c: Context) = View(c).apply {
        setBackgroundColor(INK)
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(c, 2)).apply { topMargin = dp(c, 18); bottomMargin = dp(c, 4) }
    }
}
