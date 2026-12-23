package expo.modules.notifreader

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject

/** Dipanggil Android untuk tiap notifikasi baru; hanya notifikasi aplikasi bank/e-wallet yang memuat nominal yang disimpan. */
class NotifReaderService : NotificationListenerService() {
  companion object {
    /** Sedang tersambung ke Android? Izinnya bisa tetap aktif padahal penghemat baterai sudah memutus layanannya. */
    @Volatile
    var connected = false
      private set

    /** Minta Android menyambungkan layanan yang terputus. Izin yang sudah diberikan pengguna tidak berubah. */
    fun reconnect(c: Context) {
      val me = ComponentName(c, NotifReaderService::class.java)
      if (Build.VERSION.SDK_INT >= 34) {
        // requestRebind saja diabaikan bila sebelumnya tidak dilepas. Komponennya jangan dimatikan di sini:
        // Android 15 ke atas bisa mencabut izin layanan yang komponennya sedang mati.
        NotificationListenerService.requestUnbind(me)
      } else {
        val pm = c.packageManager
        pm.setComponentEnabledSetting(me, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
        pm.setComponentEnabledSetting(me, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
      }
      NotificationListenerService.requestRebind(me)
    }
  }

  override fun onListenerConnected() {
    connected = true
    // Notifikasi yang datang selama layanan terputus masih ada di bilah notifikasi: simpan yang lebih baru dari yang terakhir dilihat.
    try {
      val since = NotifStore.lastSeen(this)
      if (since == 0L) {
        NotifStore.setLastSeen(this, System.currentTimeMillis())
      } else {
        activeNotifications?.filter { it.postTime > since }?.sortedBy { it.postTime }?.forEach { onNotificationPosted(it) }
      }
    } catch (e: Exception) {
      // Bilah notifikasi tidak bisa dibaca sekarang; notifikasi berikutnya tetap masuk seperti biasa.
    }
  }

  override fun onListenerDisconnected() {
    connected = false
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    try {
      val n = sbn.notification ?: return
      if (sbn.isOngoing || (n.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
      if (sbn.packageName == packageName || !NotifStore.isWatched(this, sbn.packageName)) return
      NotifStore.setLastSeen(this, sbn.postTime)
      val ex = n.extras ?: return
      val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
      val big = ex.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString() ?: ""
      val text = big.ifBlank { ex.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: "" }
      val all = "$title $text".lowercase()
      if (!all.contains("rp") && !all.contains("idr")) return
      NotifStore.add(this, JSONObject().put("pkg", sbn.packageName).put("title", title).put("text", text).put("at", sbn.postTime))
    } catch (e: Exception) {
      // Jangan sampai notifikasi aneh membuat layanan berhenti.
    }
  }
}
