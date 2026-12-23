package com.pocketpal

import android.app.Application
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.os.Environment
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.pocketpal.specs.NativePythonDocumentGeneratorSpec
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.Executors

@ReactModule(name = NativePythonDocumentGeneratorSpec.NAME)
class PythonDocumentGeneratorModule(
  reactContext: ReactApplicationContext
) : NativePythonDocumentGeneratorSpec(reactContext) {

  private val executor = Executors.newSingleThreadExecutor()

  override fun getName(): String = NativePythonDocumentGeneratorSpec.NAME

  override fun generateDocument(requestJson: String, promise: Promise) {
    executor.execute {
      try {
        promise.resolve(createDocument(requestJson))
      } catch (error: Exception) {
        promise.reject("DOCUMENT_GENERATION_ERROR", error.message, error)
      }
    }
  }

  private fun createDocument(requestJson: String): String {
    val appContext = reactApplicationContext.applicationContext
    val outputBase = appContext.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS)
      ?: appContext.filesDir
    val outputDir = File(outputBase, "PocketPal/GeneratedDocuments")
    if (!outputDir.exists() && !outputDir.mkdirs()) {
      throw IllegalStateException("Unable to create the document output folder.")
    }

    synchronized(PYTHON_LOCK) {
      if (!Python.isStarted()) {
        Python.start(AndroidPlatform(appContext as Application))
      }
    }

    val response = Python.getInstance()
      .getModule("document_generator")
      .callAttr("generate_document", requestJson, outputDir.absolutePath)
      .toString()
    val metadata = JSONObject(response)
    val file = File(metadata.getString("file_path")).canonicalFile
    val canonicalDir = outputDir.canonicalFile
    if (file.parentFile != canonicalDir) {
      throw SecurityException("The generated document path was outside the app's document folder.")
    }

    if (metadata.optString("format") == "pdf") {
      renderPdf(
        title = metadata.optString("title"),
        content = metadata.optString("content"),
        outputFile = file
      )
      metadata.remove("content")
    }

    if (!file.isFile || file.length() <= 0L) {
      throw IllegalStateException("The document generator did not create a readable file.")
    }

    metadata.put("file_path", file.absolutePath)
    metadata.put("file_name", file.name)
    metadata.put("size_bytes", file.length())
    return metadata.toString()
  }

  /**
   * PDF output is drawn with Android's system fonts so Bengali and other
   * Unicode scripts supported by the phone don't require bundled font files.
   */
  private fun renderPdf(title: String, content: String, outputFile: File) {
    val pdf = PdfDocument()
    val pageWidth = 595
    val pageHeight = 842
    val margin = 48f
    val usableWidth = pageWidth - margin * 2
    val bottom = pageHeight - margin

    var pageNumber = 1
    var page: PdfDocument.Page = pdf.startPage(
      PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create()
    )
    var canvas: Canvas = page.canvas
    var y = margin

    fun nextPage() {
      pdf.finishPage(page)
      pageNumber += 1
      page = pdf.startPage(
        PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create()
      )
      canvas = page.canvas
      y = margin
    }

    fun addText(text: String, size: Float, bold: Boolean, gapBefore: Float = 0f) {
      y += gapBefore
      val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = android.graphics.Color.BLACK
        textSize = size
        typeface = Typeface.create("sans-serif", if (bold) Typeface.BOLD else Typeface.NORMAL)
      }
      for (line in wrapText(text, paint, usableWidth)) {
        if (y + size * 1.5f > bottom) nextPage()
        canvas.drawText(line, margin, y, paint)
        y += size * 1.5f
      }
      y += 3f
    }

    addText(title, 23f, true)
    y += 8f

    for (rawLine in content.split('\n')) {
      val trimmed = rawLine.trim()
      if (trimmed.isEmpty()) {
        y += 6f
        continue
      }
      if (trimmed.matches(Regex("""^\|?\s*:?-{3,}.*$"""))) continue

      val heading = Regex("""^(#{1,3})\s+(.+)$""").matchEntire(trimmed)
      if (heading != null) {
        val level = heading.groupValues[1].length
        val size = when (level) { 1 -> 18f; 2 -> 15f; else -> 13f }
        addText(stripMarkdown(heading.groupValues[2]), size, true, 8f)
        continue
      }

      val bullet = Regex("""^[-*+]\s+(.+)$""").matchEntire(trimmed)
      val numbered = Regex("""^\d+[.)]\s+(.+)$""").matchEntire(trimmed)
      val text = when {
        bullet != null -> "•  ${stripMarkdown(bullet.groupValues[1])}"
        numbered != null -> "${numbered.groupValues[0].substringBefore(' ')}  ${stripMarkdown(numbered.groupValues[1])}"
        trimmed.startsWith(">") -> "  ${stripMarkdown(trimmed.removePrefix(">").trim())}"
        trimmed.startsWith("|") -> trimmed.trim('|').split('|').joinToString("  · ") { stripMarkdown(it.trim()) }
        else -> stripMarkdown(trimmed)
      }
      addText(text, 11f, false)
    }

    pdf.finishPage(page)
    try {
      FileOutputStream(outputFile).use { stream -> pdf.writeTo(stream) }
    } finally {
      pdf.close()
    }
  }

  private fun wrapText(text: String, paint: Paint, maxWidth: Float): List<String> {
    val words = text.split(Regex("\\s+")).filter { it.isNotEmpty() }
    if (words.isEmpty()) return listOf("")
    val lines = mutableListOf<String>()
    var current = ""
    for (word in words) {
      val candidate = if (current.isEmpty()) word else "$current $word"
      if (paint.measureText(candidate) <= maxWidth || current.isEmpty()) {
        current = candidate
      } else {
        lines.add(current)
        current = word
      }
    }
    if (current.isNotEmpty()) lines.add(current)
    return lines
  }

  private fun stripMarkdown(value: String): String {
    return value
      .replace(Regex("""\*\*(.*?)\*\*""")) { it.groupValues[1] }
      .replace(Regex("""\*(.*?)\*""")) { it.groupValues[1] }
      .replace(Regex("""`(.*?)`""")) { it.groupValues[1] }
  }

  override fun invalidate() {
    executor.shutdown()
    super.invalidate()
  }

  companion object {
    private val PYTHON_LOCK = Any()
  }
}
