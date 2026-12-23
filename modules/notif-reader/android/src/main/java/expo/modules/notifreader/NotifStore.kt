package expo.modules.notifreader

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Antrean notifikasi bank/e-wallet di SharedPreferences: tetap terisi walau aplikasi sedang tertutup. */
object NotifStore {
  private const val PREFS = "rupialog_notif_reader"
  private const val KEY_PENDING = "pending"
  private const val KEY_WATCH = "watch"
  private const val KEY_SEEN = "seen"
  private const val MAX = 100
  private const val RESEND_MS = 2 * 60_000L

  private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** Kata kunci nama paket aplikasi bank/e-wallet (mis. "bca", "gojek"); dikirim dari JS agar bisa diperbarui lewat OTA. */
  fun setWatch(c: Context, keywords: List<String>) {
    prefs(c).edit().putString(KEY_WATCH, keywords.joinToString(",") { it.lowercase() }).apply()
  }

  /** Cocok bila salah satu bagian nama paket diawali kata kunci: "id.dana" → "dana", tapi "com.canada" tidak. */
  fun isWatched(c: Context, pkg: String): Boolean {
    val words = (prefs(c).getString(KEY_WATCH, "") ?: "").split(",").filter { it.isNotEmpty() }
    if (words.isEmpty()) return false
    val parts = pkg.lowercase().split(".")
    return parts.any { p -> words.any { w -> p.startsWith(w) } }
  }

  /** Waktu notifikasi bank/e-wallet terakhir yang sampai ke layanan; 0 bila belum pernah. */
  fun lastSeen(c: Context): Long = prefs(c).getLong(KEY_SEEN, 0L)

  fun setLastSeen(c: Context, at: Long) {
    prefs(c).edit().putLong(KEY_SEEN, at).apply()
  }

  @Synchronized
  fun add(c: Context, item: JSONObject) {
    val arr = JSONArray(prefs(c).getString(KEY_PENDING, "[]") ?: "[]")
    // Notifikasi yang sama sering dikirim ulang (diperbarui): simpan sekali. Pembayaran kembar yang asli berselang lebih lama.
    for (i in 0 until arr.length()) {
      val o = arr.getJSONObject(i)
      val same = listOf("pkg", "title", "text").all { o.optString(it) == item.optString(it) }
      if (same && Math.abs(o.optLong("at") - item.optLong("at")) < RESEND_MS) return
    }
    arr.put(item)
    val out = JSONArray()
    for (i in maxOf(0, arr.length() - MAX) until arr.length()) out.put(arr.get(i))
    prefs(c).edit().putString(KEY_PENDING, out.toString()).apply()
  }

  @Synchronized
  fun take(c: Context): String {
    val p = prefs(c)
    val s = p.getString(KEY_PENDING, "[]") ?: "[]"
    if (s == "[]") return s
    p.edit().putString(KEY_PENDING, "[]").apply()
    return s
  }
}
