package id.ac.unsia.uangkos.notifications

import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.provider.Settings

object NotificationAccess {
    fun granted(context:Context):Boolean {
        val component=ComponentName(context,BankNotificationListener::class.java)
        if(Build.VERSION.SDK_INT>=27)return context.getSystemService(NotificationManager::class.java).isNotificationListenerAccessGranted(component)
        val enabled=Settings.Secure.getString(context.contentResolver,"enabled_notification_listeners")?:return false
        return enabled.split(':').mapNotNull { ComponentName.unflattenFromString(it) }.contains(component)
    }
}
