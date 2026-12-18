package expo.modules.notifreader

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject

/** Dipanggil Android untuk tiap notifikasi baru; hanya notifikasi aplikasi bank/e-wallet yang memuat nominal yang disimpan. */
class NotifReaderService : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    try {
      val n = sbn.notification ?: return
      if (sbn.isOngoing || (n.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
      if (sbn.packageName == packageName || !NotifStore.isWatched(this, sbn.packageName)) return
      val ex = n.extras ?: return
      val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
      val text = (ex.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: ex.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: ""
      val all = "$title $text".lowercase()
      if (!all.contains("rp") && !all.contains("idr")) return
      NotifStore.add(this, JSONObject().put("pkg", sbn.packageName).put("title", title).put("text", text).put("at", sbn.postTime))
    } catch (e: Exception) {
      // Jangan sampai notifikasi aneh membuat layanan berhenti.
    }
  }
}
