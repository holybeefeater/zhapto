package app.zhapto.android

import app.zhapto.android.ScreenText.Piece
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenTextTest {
    @Test
    fun `bill columns are joined into one line per row, in reading order`() {
        // A Blinkit-style bill: labels on the left, amounts on the right, returned as separate pieces out of order.
        val pieces = listOf(
            Piece("₹10", 640, 1128, 700, 1152),
            Piece("Handling charge", 75, 1126, 230, 1154),
            Piece("Items total", 75, 1084, 180, 1112),
            Piece("₹119", 650, 1086, 700, 1110),
            Piece("Grand total", 44, 1268, 180, 1300),
            Piece("₹164", 640, 1270, 700, 1298),
            Piece("Delivery charge", 75, 1170, 225, 1198),
            Piece("₹35", 660, 1172, 700, 1196),
        )
        val read = ScreenText.read("bill", pieces)
        assertEquals(listOf("Items total ₹119", "Handling charge ₹10", "Delivery charge ₹35", "Grand total ₹164"), read.lines.map { it.text })
        assertEquals("Items total ₹119\nHandling charge ₹10\nDelivery charge ₹35\nGrand total ₹164", read.text)
    }

    @Test
    fun `a small Not now under a big Allow stays on its own line with its own height`() {
        val lines = ScreenText.assemble(listOf(Piece("Allow", 300, 470, 420, 510), Piece("Not now", 330, 530, 390, 542)))
        assertEquals(2, lines.size)
        assertEquals(40, lines[0].h)
        assertEquals(12, lines[1].h)
    }

    @Test
    fun `blank pieces are dropped and whitespace is collapsed`() {
        val lines = ScreenText.assemble(listOf(Piece("  3\n left ", 10, 10, 60, 30), Piece(" ", 70, 10, 80, 30), Piece("x", 0, 0, 0, 0)))
        assertEquals(listOf("3 left"), lines.map { it.text })
    }

    @Test
    fun `json escapes quotes, newlines and control characters`() {
        val js = ScreenText.toJson(listOf(ScreenRead("a\"b", "line 1\nline \\2\u0001", listOf(TextLine("x", 12, 30)))))
        assertEquals("[{\"name\":\"a\\\"b\",\"text\":\"line 1\\nline \\\\2\\u0001\",\"lines\":[{\"text\":\"x\",\"h\":12,\"y\":30}]}]", js)
    }

    @Test
    fun `pending keeps only the latest screens`() {
        Pending.screens.clear()
        repeat(Pending.MAX + 3) { Pending.add(ScreenRead("s$it", "", emptyList())) }
        assertEquals(Pending.MAX, Pending.screens.size)
        assertTrue(Pending.screens.first().name == "s3")
    }
}
