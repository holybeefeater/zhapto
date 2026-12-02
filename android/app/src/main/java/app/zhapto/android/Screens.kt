package app.zhapto.android

/** One line of text on a screen, with its height and position in pixels (used to compare "Not now" with "Allow"). */
data class TextLine(val text: String, val h: Int, val y: Int)

/** One screen read by Zhapto: a screenshot, a bubble capture or a live-reader snapshot. */
data class ScreenRead(val name: String, val text: String, val lines: List<TextLine>)

/** Pure helpers shared by OCR and the live reader. No Android types, so they are unit-tested on the JVM. */
object ScreenText {
    /** A piece of text with its box on screen (an OCR line or an accessibility node). */
    data class Piece(val text: String, val left: Int, val top: Int, val right: Int, val bottom: Int) {
        val height get() = bottom - top
        val centerY get() = (top + bottom) / 2
    }

    /**
     * Rebuild screen rows from pieces. Apps lay a bill out in columns ("Handling charge" on the left, "₹10" on the
     * right), and OCR or the accessibility tree return them as separate pieces; the bill reader needs them on one
     * line, in reading order. Pieces whose vertical centres are within half a line of each other share a row.
     */
    fun assemble(pieces: List<Piece>): List<TextLine> {
        val clean = pieces.filter { it.text.isNotBlank() && it.height > 0 }
            .map { it.copy(text = it.text.replace(Regex("\\s+"), " ").trim()) }
            .sortedWith(compareBy({ it.top }, { it.left }))
        val rows = mutableListOf<MutableList<Piece>>()
        for (p in clean) {
            val row = rows.lastOrNull()
            if (row != null) {
                val ref = row.first()
                val tol = minOf(ref.height, p.height) / 2
                if (kotlin.math.abs(p.centerY - ref.centerY) <= tol) { row.add(p); continue }
            }
            rows.add(mutableListOf(p))
        }
        return rows.map { row ->
            val sorted = row.sortedBy { it.left }
            TextLine(sorted.joinToString(" ") { it.text }, sorted.maxOf { it.height }, sorted.minOf { it.top })
        }
    }

    fun read(name: String, pieces: List<Piece>): ScreenRead {
        val lines = assemble(pieces)
        return ScreenRead(name, lines.joinToString("\n") { it.text }, lines)
    }

    fun json(s: String): String {
        val b = StringBuilder("\"")
        for (c in s) when {
            c == '"' -> b.append("\\\"")
            c == '\\' -> b.append("\\\\")
            c == '\n' -> b.append("\\n")
            c == '\r' -> b.append("\\r")
            c == '\t' -> b.append("\\t")
            c < ' ' || c == ' ' || c == ' ' -> b.append(String.format("\\u%04x", c.code))
            else -> b.append(c)
        }
        return b.append('"').toString()
    }

    /** The input the shared JavaScript core expects: [{ name, text, lines: [{ text, h, y }] }]. */
    fun toJson(screens: List<ScreenRead>): String = screens.joinToString(",", "[", "]") { s ->
        "{\"name\":${json(s.name)},\"text\":${json(s.text)},\"lines\":" +
            s.lines.joinToString(",", "[", "]") { "{\"text\":${json(it.text)},\"h\":${it.h},\"y\":${it.y}}" } + "}"
    }
}

/** Screens waiting to be shown on the result page; cleared when the person starts over. Never written to disk. */
object Pending {
    const val MAX = 8
    val screens = mutableListOf<ScreenRead>()
    fun add(s: ScreenRead) { screens.add(s); while (screens.size > MAX) screens.removeAt(0) }
    fun replaceAll(list: List<ScreenRead>) { screens.clear(); list.takeLast(MAX).forEach { screens.add(it) } }
}
