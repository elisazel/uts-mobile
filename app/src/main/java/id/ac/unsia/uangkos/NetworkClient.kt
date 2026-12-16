package id.ac.unsia.uangkos

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate

class NetworkClient {
    private val active=java.util.Collections.newSetFromMap(java.util.concurrent.ConcurrentHashMap<HttpURLConnection,Boolean>())
    fun cancelAll(){active.forEach {it.disconnect()}}
    fun rate(isCurrent:()->Boolean={true}):JSONObject {
        val result=request("https://api.frankfurter.dev/v2/rate/USD/IDR",isCurrent=isCurrent)
        require(result.optString("base")=="USD"&&result.optString("quote")=="IDR"&&result.optDouble("rate",-1.0).let {it.isFinite()&&it>0&&it<1e9}){"Kurs yang diterima tidak valid."}
        require(LocalDate.parse(result.getString("date")).toString()==result.getString("date")){"Tanggal kurs tidak valid."}
        return JSONObject().put("base","USD").put("quote","IDR").put("rate",result.getDouble("rate")).put("date",result.getString("date")).put("fetchedAt",System.currentTimeMillis()).put("source","Frankfurter")
    }
    fun analyze(input:JSONObject,isCurrent:()->Boolean={true}):JSONObject {
        require(input.optBoolean("consent")){"Persetujuan untuk permintaan ini diperlukan."}
        val base=BuildConfig.AI_BASE_URL.trimEnd('/')
        require(base.isNotBlank()&&BuildConfig.AI_CLIENT_TOKEN.isNotBlank()){"Layanan AI belum dikonfigurasi. Catatan lokal tetap tersedia."}
        val url=URL(base)
        val local=url.host in setOf("10.0.2.2","127.0.0.1","localhost")
        require(url.userInfo==null&&url.ref==null&&(url.protocol=="https"||(BuildConfig.DEBUG&&local&&url.protocol=="http"))){"Alamat layanan AI harus HTTPS; HTTP hanya untuk debug lokal."}
        val result=request("$base/api/analyze",input,BuildConfig.AI_CLIENT_TOKEN,isCurrent)
        require(result.has("summary")&&result.has("suggestions")&&result.has("limitations")&&result.getJSONArray("suggestions").length()<=3){"Format hasil AI tidak valid."}
        return result
    }
    private fun request(address:String,body:JSONObject?=null,token:String?=null,isCurrent:()->Boolean):JSONObject {
        require(isCurrent()){"Permintaan dibatalkan."}
        val connection=URL(address).openConnection() as HttpURLConnection
        active.add(connection)
        try {
            require(isCurrent()){"Permintaan dibatalkan."}
            connection.connectTimeout=8000;connection.readTimeout=20000;connection.instanceFollowRedirects=false
            connection.setRequestProperty("Accept","application/json")
            if(token!=null)connection.setRequestProperty("Authorization","Bearer $token")
            if(body!=null){val bytes=body.toString().toByteArray(Charsets.UTF_8);require(bytes.size<=16384){"Ringkasan terlalu besar."};connection.requestMethod="POST";connection.doOutput=true;connection.setRequestProperty("Content-Type","application/json");connection.setFixedLengthStreamingMode(bytes.size);require(isCurrent()){"Permintaan dibatalkan."};connection.outputStream.use {require(isCurrent()){"Permintaan dibatalkan."};it.write(bytes)}}
            require(isCurrent()){"Permintaan dibatalkan."}
            val success=connection.responseCode in 200..299
            val stream=if(success)connection.inputStream else connection.errorStream
            val text=stream?.use { input->
                val output=java.io.ByteArrayOutputStream();val buffer=ByteArray(4096)
                while(true){val size=input.read(buffer);if(size<0)break;require(output.size()+size<=65536){"Respons terlalu besar."};output.write(buffer,0,size)}
                output.toString("UTF-8")
            }?:"{}"
            val result=JSONObject(text)
            if(!success)throw IllegalStateException(result.optString("error","Layanan tidak tersedia. Silakan coba lagi.").take(350))
            return result
        }finally {active.remove(connection);connection.disconnect()}
    }
}
