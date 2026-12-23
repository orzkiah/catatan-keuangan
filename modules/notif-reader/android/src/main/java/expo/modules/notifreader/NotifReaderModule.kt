package expo.modules.notifreader

import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NotifReaderModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("Context belum siap")

  override fun definition() = ModuleDefinition {
    Name("NotifReader")

    /** Sudah diberi izin "Akses notifikasi" di pengaturan HP? */
    Function("isEnabled") {
      val flat = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
      flat.split(":").any { it.startsWith(context.packageName + "/") }
    }

    /** Layanannya sedang tersambung? Izin yang aktif saja belum berarti notifikasi terbaca. */
    Function("isConnected") {
      NotifReaderService.connected
    }

    Function("reconnect") {
      NotifReaderService.reconnect(context)
    }

    Function("openSettings") {
      context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    Function("setWatch") { keywords: List<String> ->
      NotifStore.setWatch(context, keywords)
    }

    /** JSON array notifikasi yang terkumpul sejak terakhir diambil; antrean dikosongkan. */
    Function("takePending") {
      NotifStore.take(context)
    }
  }
}
