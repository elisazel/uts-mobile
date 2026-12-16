package id.ac.unsia.uangkos.notifications

import android.app.Notification
import android.content.Intent
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import id.ac.unsia.uangkos.UangKosApp
import java.util.concurrent.Executors

class BankNotificationListener:NotificationListenerService() {
    private val worker=Executors.newSingleThreadExecutor()
    override fun onNotificationPosted(sbn:StatusBarNotification?) {
        if(sbn==null||sbn.packageName!=BankDemoParser.SOURCE_PACKAGE)return
        worker.execute {
            try {
                val repository=(application as UangKosApp).repository
                val changed=repository.ingest(sbn.packageName,sbn.key,sbn.postTime,sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) {
                    val extras=sbn.notification.extras
                    (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?:extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()
                }
                if(changed)sendBroadcast(Intent(ACTION_CHANGED).setPackage(packageName))
            }catch(_:Exception) { /* Invalid inputs and unavailable storage must not leak notification text to logs. */ }
        }
    }
    override fun onListenerDisconnected() {
        try {(application as UangKosApp).repository.onAccessDisconnected();sendBroadcast(Intent(ACTION_CHANGED).setPackage(packageName))}catch(_:Exception) { }
        super.onListenerDisconnected()
    }
    override fun onDestroy(){worker.shutdownNow();super.onDestroy()}
    companion object { const val ACTION_CHANGED="id.ac.unsia.uangkos.DATA_CHANGED" }
}
