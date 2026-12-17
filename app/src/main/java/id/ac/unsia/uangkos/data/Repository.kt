package id.ac.unsia.uangkos.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import id.ac.unsia.uangkos.notifications.BankDemoParser
import id.ac.unsia.uangkos.notifications.NotificationAccess
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.time.LocalDate

/** All financial writes, confirmations and detection settings share one lock and one private DB. */
class Repository(
    context:Context,
    databaseName:String="uangkos.db",
    private val hasAccess:()->Boolean={ NotificationAccess.granted(context) },
    private val now:()->Long={ System.currentTimeMillis() }
) {
    private val lock=Any()
    private var resetGeneration=0L
    fun generation():Long=synchronized(lock){resetGeneration}
    private val helper=object:SQLiteOpenHelper(context.applicationContext,databaseName,null,1) {
        override fun onCreate(db:SQLiteDatabase) {
            db.execSQL("CREATE TABLE finance(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, body TEXT NOT NULL)")
            db.execSQL("CREATE TABLE settings(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)")
            db.execSQL("CREATE TABLE drafts(id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, ref_hash TEXT, amount INTEGER NOT NULL, post_time INTEGER NOT NULL, status TEXT NOT NULL, transaction_id TEXT, hidden INTEGER NOT NULL DEFAULT 0, changed INTEGER NOT NULL DEFAULT 0)")
            db.execSQL("CREATE UNIQUE INDEX draft_reference ON drafts(ref_hash) WHERE ref_hash IS NOT NULL")
            db.execSQL("CREATE TABLE cache(name TEXT PRIMARY KEY, body TEXT NOT NULL)")
            db.execSQL("INSERT INTO finance VALUES(1,0,?)",arrayOf(initialFinance().toString()))
            db.execSQL("INSERT INTO settings VALUES(1,?)",arrayOf(initialNotification().toString()))
        }
        override fun onUpgrade(db:SQLiteDatabase,oldVersion:Int,newVersion:Int) {
            error("Migrasi database diperlukan; data tidak dihapus otomatis.")
        }
    }.apply { setWriteAheadLoggingEnabled(true) }
    private fun db()=helper.writableDatabase
    private fun finance(database:SQLiteDatabase):Pair<Long,JSONObject> = database.rawQuery("SELECT revision,body FROM finance WHERE id=1",null).use { c->check(c.moveToFirst());c.getLong(0) to JSONObject(c.getString(1)) }
    private fun notification(database:SQLiteDatabase):JSONObject=database.rawQuery("SELECT body FROM settings WHERE id=1",null).use { c->check(c.moveToFirst());JSONObject(c.getString(0)) }
    private fun snapshotLocked(database:SQLiteDatabase):JSONObject {
        val (revision,state)=finance(database)
        val drafts=JSONArray()
        database.rawQuery("SELECT id,amount,post_time,status,transaction_id,hidden,changed FROM drafts ORDER BY post_time",null).use { c->while(c.moveToNext())drafts.put(JSONObject().put("id",c.getString(0)).put("amount",c.getLong(1)).put("postTime",c.getLong(2)).put("status",c.getString(3)).put("transactionId",if(c.isNull(4))JSONObject.NULL else c.getString(4)).put("hidden",c.getInt(5)==1).put("changed",c.getInt(6)==1).put("sourcePackage",BankDemoParser.SOURCE_PACKAGE)) }
        val prefs=notification(database)
        val granted=hasAccess()
        if(prefs.optBoolean("enabled")&&!granted){prefs.put("enabled",false);database.execSQL("UPDATE settings SET body=? WHERE id=1",arrayOf(prefs.toString()))}
        prefs.put("granted",granted)
        val rate=database.rawQuery("SELECT body FROM cache WHERE name='rate'",null).use { c->if(c.moveToFirst())JSONObject(c.getString(0))else JSONObject.NULL }
        return JSONObject().put("revision",revision).put("state",state).put("drafts",drafts).put("notification",prefs).put("rate",rate)
    }
    fun snapshot():JSONObject=synchronized(lock){snapshotLocked(db())}
    private fun writeFinance(database:SQLiteDatabase,revision:Long,state:JSONObject) {
        validateFinance(state)
        database.execSQL("UPDATE finance SET revision=?,body=? WHERE id=1",arrayOf(revision+1,state.toString()))
    }
    fun save(expectedRevision:Long,raw:String):JSONObject=synchronized(lock) {
        require(raw.length<=2_000_000){"Data terlalu besar."}
        val database=db();database.beginTransaction()
        try { val (revision,_)=finance(database);require(revision==expectedRevision){"Data berubah. Muat ulang lalu coba lagi."};writeFinance(database,revision,JSONObject(raw));database.setTransactionSuccessful() }
        finally {database.endTransaction()}
        snapshotLocked(database)
    }
    fun configure(values:JSONObject):JSONObject=synchronized(lock) {
        val database=db();val prefs=notification(database)
        for(key in listOf("enabled","sourceEnabled","disclosed"))if(values.has(key))prefs.put(key,values.getBoolean(key))
        if(values.optBoolean("disclosed")){prefs.put("consentAt",now());prefs.put("consentVersion",1)}
        if(prefs.optBoolean("enabled")) {
            require(prefs.optBoolean("disclosed")&&prefs.optBoolean("sourceEnabled")&&hasAccess()){"Persetujuan, sumber, dan akses Android diperlukan."}
            val wasEnabled=notification(database).optBoolean("enabled")
            if(!wasEnabled)prefs.put("enabledAt",now())
        }
        database.execSQL("UPDATE settings SET body=? WHERE id=1",arrayOf(prefs.toString()))
        snapshotLocked(database)
    }
    fun onAccessDisconnected()=synchronized(lock){val database=db();val prefs=notification(database).put("enabled",false);database.execSQL("UPDATE settings SET body=? WHERE id=1",arrayOf(prefs.toString()))}
    private fun permitted(prefs:JSONObject,source:String,postTime:Long,summary:Boolean):Boolean =
        prefs.optBoolean("enabled")&&prefs.optBoolean("disclosed")&&prefs.optBoolean("sourceEnabled")&&hasAccess()&&source==BankDemoParser.SOURCE_PACKAGE&&postTime>=prefs.optLong("enabledAt")&&!summary

    /** The provider is deliberately lazy: text is never read for disabled or unselected sources. */
    fun ingest(source:String,key:String,postTime:Long,summary:Boolean=false,textProvider:()->String?):Boolean=synchronized(lock) {
        val database=db();if(!permitted(notification(database),source,postTime,summary))return@synchronized false
        val parsed=BankDemoParser.parse(textProvider())?:return@synchronized false
        val keyHash=hash("$source:$key")
        val refHash=parsed.reference?.let { hash("$source:$it") }
        database.beginTransaction()
        try {
            var exists=false
            database.rawQuery("SELECT id,amount,status,hidden FROM drafts WHERE key_hash=? OR (ref_hash IS NOT NULL AND ref_hash=?)",arrayOf(keyHash,refHash?:"")).use { c->
                if(c.moveToFirst()) {
                    exists=true
                    if(c.getInt(3)==0) {
                        if(c.getString(2)=="PENDING")database.execSQL("UPDATE drafts SET amount=?,post_time=? WHERE id=?",arrayOf(parsed.amount,postTime,c.getString(0)))
                        else if(c.getLong(1)!=parsed.amount)database.execSQL("UPDATE drafts SET changed=1 WHERE id=?",arrayOf(c.getString(0)))
                    }
                }
            }
            if(!exists) {
                val count=database.rawQuery("SELECT COUNT(*) FROM drafts",null).use {it.moveToFirst();it.getInt(0)}
                require(count<10000){"Batas draf tercapai. Hapus seluruh data untuk memulai kembali."}
                val values=ContentValues().apply {put("id",keyHash);put("key_hash",keyHash);put("ref_hash",refHash);put("amount",parsed.amount);put("post_time",postTime);put("status","PENDING")}
                database.insertOrThrow("drafts",null,values)
            }
            database.setTransactionSuccessful()
        }finally { database.endTransaction() }
        true
    }
    fun confirm(id:String,changes:JSONObject):JSONObject=synchronized(lock) {
        val database=db();database.beginTransaction()
        try {
            val status=database.rawQuery("SELECT status FROM drafts WHERE id=?",arrayOf(id)).use { c->require(c.moveToFirst()){"Draf tidak ditemukan."};c.getString(0) }
            if(status=="PENDING") {
                val (revision,state)=finance(database)
                val amount=amount(changes,"amount")
                val category=changes.getString("category")
                val date=changes.getString("date")
                val note=changes.optString("note","").trim()
                require(category in EXPENSE_CATEGORIES&&validDate(date)&&date<=LocalDate.now().toString()&&note.length<=200){"Nominal, kategori, tanggal atau catatan tidak valid."}
                val transactions=state.getJSONArray("transactions")
                val transactionId="notification-$id"
                for(i in 0 until transactions.length())require(transactions.getJSONObject(i).optString("sourceDraftId")!=id){"Draf sudah dicatat."}
                transactions.put(JSONObject().put("id",transactionId).put("type","expense").put("amount",amount).put("category",category).put("date",date).put("note",note).put("source","notification").put("sourceDraftId",id))
                writeFinance(database,revision,state)
                database.execSQL("UPDATE drafts SET status='CONFIRMED',transaction_id=? WHERE id=?",arrayOf(transactionId,id))
            } else require(status=="CONFIRMED"){"Draf sudah ditolak."}
            database.setTransactionSuccessful()
        }finally {database.endTransaction()}
        snapshotLocked(database)
    }
    fun reject(id:String):JSONObject=synchronized(lock){val database=db();database.execSQL("UPDATE drafts SET status='REJECTED' WHERE id=? AND status='PENDING'",arrayOf(id));snapshotLocked(database)}
    fun clearDrafts():JSONObject=synchronized(lock){val database=db();database.execSQL("UPDATE drafts SET status=CASE WHEN status='PENDING' THEN 'REJECTED' ELSE status END,hidden=1,amount=0,post_time=0,changed=0");snapshotLocked(database)}
    fun cacheRate(rate:JSONObject,expectedGeneration:Long)=synchronized(lock){require(expectedGeneration==resetGeneration){"Permintaan dibatalkan setelah penghapusan data."};db().execSQL("INSERT OR REPLACE INTO cache(name,body) VALUES('rate',?)",arrayOf(rate.toString()))}
    fun reset():JSONObject=synchronized(lock){
        resetGeneration++
        val database=db();database.beginTransaction()
        try {val (revision,_)=finance(database);writeFinance(database,revision,initialFinance());database.execSQL("DELETE FROM drafts");database.execSQL("DELETE FROM cache");database.execSQL("UPDATE settings SET body=? WHERE id=1",arrayOf(initialNotification().toString()));database.setTransactionSuccessful()}
        finally {database.endTransaction()};snapshotLocked(database)
    }
    fun close()=synchronized(lock){helper.close()}
    companion object {
        val EXPENSE_CATEGORIES=setOf("makan","transportasi","kos","tagihan","kuliah","hiburan","kesehatan","lainnya")
        private val INCOME_CATEGORIES=setOf("kiriman","beasiswa","kerja","lainnya_masuk")
        private fun initialFinance()=JSONObject("""{"version":1,"settings":{"openingBalance":0,"reserve":0,"nextIncomeDate":null},"transactions":[],"budgets":{},"bills":[]}""")
        private fun initialNotification()=JSONObject("""{"enabled":false,"sourceEnabled":false,"disclosed":false,"enabledAt":0}""")
        private fun hash(text:String)=MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it.toInt() and 0xff)}
        private fun validDate(text:String):Boolean=try {text.length==10&&LocalDate.parse(text).toString()==text&&text>="2000-01-01"&&text<="2100-12-31"}catch(_:Exception){false}
        private fun amount(obj:JSONObject,key:String,allowZero:Boolean=false):Long {
            val raw=obj.get(key).toString();require(raw.matches(Regex("[0-9]{1,12}"))){"Nominal rupiah harus bulat."}
            val value=raw.toLong();require(value in (if(allowZero)0L else 1L)..999999999999L){"Nominal tidak valid."};return value
        }
        private fun validateFinance(state:JSONObject) {
            require(state.getInt("version")==1){"Versi data tidak didukung."}
            val settings=state.getJSONObject("settings");amount(settings,"openingBalance",true);amount(settings,"reserve",true)
            require(settings.isNull("nextIncomeDate")||validDate(settings.getString("nextIncomeDate"))){"Tanggal pemasukan tidak valid."}
            val transactions=state.getJSONArray("transactions")
            val bills=state.getJSONArray("bills")
            val budgets=state.getJSONObject("budgets")
            require(transactions.length()<=5000&&bills.length()<=1000){"Batas jumlah catatan tercapai."}
            val ids=mutableSetOf<String>()
            val draftIds=mutableSetOf<String>()
            val byId=mutableMapOf<String,JSONObject>()
            for(i in 0 until transactions.length()) {
                val t=transactions.getJSONObject(i)
                val id=t.getString("id");require(id.matches(Regex("[A-Za-z0-9_-]{1,100}"))&&ids.add(id)){"ID transaksi tidak valid atau ganda."}
                amount(t,"amount");val type=t.getString("type");require(type in setOf("expense","income")){"Jenis transaksi tidak valid."}
                require(t.getString("category") in (if(type=="income")INCOME_CATEGORIES else EXPENSE_CATEGORIES)&&validDate(t.getString("date"))&&t.getString("date")<=LocalDate.now().toString()&&t.optString("note").length<=200){"Data transaksi tidak valid."}
                require(t.optString("source","manual") in setOf("manual","bill","notification")){"Sumber transaksi tidak valid."}
                if(t.has("sourceDraftId"))require(draftIds.add(t.getString("sourceDraftId"))){"Draf tercatat ganda."}
                byId[id]=t
            }
            val billIds=mutableSetOf<String>()
            val payments=mutableSetOf<String>()
            for(i in 0 until bills.length()) {
                val b=bills.getJSONObject(i);require(billIds.add(b.getString("id"))&&b.getString("id").matches(Regex("[A-Za-z0-9_-]{1,100}"))&&b.getString("title").length in 1..80&&validDate(b.getString("dueDate"))){"Tagihan tidak valid."};val value=amount(b,"amount")
                if(!b.isNull("paymentTransactionId")) {val payment=b.getString("paymentTransactionId");val t=byId[payment];require(payments.add(payment)&&t!=null&&t.getString("type")=="expense"&&t.getLong("amount")==value){"Tautan pembayaran tidak valid."}}
            }
            val keys=budgets.keys();while(keys.hasNext()){val key=keys.next();val parts=key.split(":");require(parts.size==2&&parts[0].matches(Regex("20[0-9]{2}-(0[1-9]|1[0-2])"))&&parts[1] in EXPENSE_CATEGORIES){"Anggaran tidak valid."};amount(budgets,key,true)}
        }
    }
}
