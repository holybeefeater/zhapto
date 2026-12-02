package app.zhapto.android

import android.graphics.Bitmap
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

/** On-device text recognition (ML Kit via Google Play services). The picture is read on the phone and discarded. */
object Ocr {
    private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

    fun read(bitmap: Bitmap, name: String, done: (ScreenRead?) -> Unit) {
        recognizer.process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener { result ->
                val pieces = result.textBlocks.flatMap { it.lines }.mapNotNull { line ->
                    line.boundingBox?.let { ScreenText.Piece(line.text, it.left, it.top, it.right, it.bottom) }
                }
                done(ScreenText.read(name, pieces))
            }
            .addOnFailureListener { done(null) }
    }
}
