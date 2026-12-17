package id.ac.unsia.uangkos

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.webkit.JavascriptInterface
import id.ac.unsia.uangkos.data.Repository
import id.ac.unsia.uangkos.notifications.BankNotificationListener
import id.ac.unsia.uangkos.notifications.BankDemoParser
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

class NativeBridge(private val activity:MainActivity,private val repository:Repository) {
    private val executor=Executors.newFixedThreadPool(2)
    private val requests=ConcurrentHashMap<String,JSONObject>()
    private val network=NetworkClient()
    private val requestGeneration=java.util.concurrent.atomic.AtomicLong()
    private val jobs=ConcurrentHashMap<String,java.util.concurrent.Future<*>>()
    private val requestLock=Any()
    private fun wrap(block:()->Any?):String=try{JSONObject().put("ok",true).put("data",block()?:JSONObject.NULL).toString()}catch(e:Exception){JSONObject().put("ok",false).put("error",e.message?.take(350)?:"Operasi gagal.").toString()}
    @JavascriptInterface fun snapshot():String=wrap {repository.snapshot()}
    @JavascriptInterface fun save(revision:Long,state:String):String=wrap {repository.save(revision,state)}
    @JavascriptInterface fun confirm(id:String,changes:String):String=wrap {repository.confirm(id,JSONObject(changes))}
    @JavascriptInterface fun reject(id:String):String=wrap {repository.reject(id)}
    @JavascriptInterface fun clearDrafts():String=wrap {repository.clearDrafts()}
    @JavascriptInterface fun reset():String=wrap {synchronized(requestLock){requestGeneration.incrementAndGet();jobs.values.forEach {it.cancel(true)};jobs.clear();network.cancelAll();requests.clear();repository.reset()}}
    @JavascriptInterface fun configure(raw:String):String=wrap {
        val values=JSONObject(raw);val result=repository.configure(values)
        if(result.getJSONObject("notification").optBoolean("enabled"))NotificationListenerService.requestRebind(ComponentName(activity,BankNotificationListener::class.java))
        // The enabled flag is the immediate gate. Revoking OS access remains a separate user choice.
        result
    }
    @JavascriptInterface fun openAccess():String=wrap {
        val intent=Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        require(intent.resolveActivity(activity.packageManager)!=null){"Pengaturan akses notifikasi tidak tersedia di perangkat ini."}
        activity.runOnUiThread {activity.startActivity(intent)}
        true
    }
    @JavascriptInterface fun openSimulator():String=wrap {
        val intent=activity.packageManager.getLaunchIntentForPackage(BankDemoParser.SOURCE_PACKAGE)
        requireNotNull(intent){"Pasang APK Bank Demo terlebih dahulu untuk mengirim notifikasi dummy."}
        activity.runOnUiThread {activity.startActivity(intent)}
        repository.snapshot()
    }
    @JavascriptInterface fun startRequest(kind:String,raw:String):String=wrap {
        require(requests.size<8){"Terlalu banyak permintaan. Coba lagi sebentar."}
        require(kind in setOf("rate","analyze")&&raw.length<=16384){"Permintaan tidak valid."}
        val id=UUID.randomUUID().toString();val generation=requestGeneration.get();val databaseGeneration=repository.generation();requests[id]=JSONObject().put("status","pending")
        val isCurrent={requestGeneration.get()==generation&&repository.generation()==databaseGeneration&&!Thread.currentThread().isInterrupted}
        jobs[id]=executor.submit {
            val result=JSONObject().put("status","done")
            try {
                require(isCurrent()){"Permintaan dibatalkan."}
                val data=if(kind=="rate")network.rate(isCurrent).also {repository.cacheRate(it,databaseGeneration)}else network.analyze(JSONObject(raw),isCurrent)
                result.put("ok",true).put("data",data)
            }catch(e:Exception){android.util.Log.e("UangKosNet", "request failed", e)
            result.put("ok",false).put("error",if(e is java.io.IOException)"Jaringan tidak tersedia atau layanan terlalu lama merespons." else e.message?.take(350)?:"Layanan tidak tersedia.")}
            synchronized(requestLock){if(isCurrent())requests[id]=result}
        }
        id
    }
    @JavascriptInterface fun pollRequest(id:String):String=wrap {
        val result=requests[id]?:throw IllegalArgumentException("Permintaan tidak ditemukan.")
        if(result.optString("status")=="done"){requests.remove(id);jobs.remove(id)}
        result
    }
    fun close(){requestGeneration.incrementAndGet();network.cancelAll();executor.shutdownNow();requests.clear();jobs.clear()}
}
