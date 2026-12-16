package id.ac.unsia.bankdemo

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.widget.*

class DemoActivity:Activity() {
    private lateinit var status:TextView
    private var pendingKind:String?=null
    private val channelId="bank-demo-payments"
    private val prefs by lazy {getSharedPreferences("demo",MODE_PRIVATE)}
    private fun dp(n:Int)=(n*resources.displayMetrics.density).toInt()
    override fun onCreate(savedInstanceState:Bundle?) {
        super.onCreate(savedInstanceState)
        val layout=LinearLayout(this).apply {orientation=LinearLayout.VERTICAL;setPadding(dp(24),dp(40),dp(24),dp(24));setBackgroundColor(Color.rgb(246,247,242))}
        fun label(text:String,size:Float,color:Int=Color.rgb(25,56,47)){layout.addView(TextView(this).apply {this.text=text;textSize=size;setTextColor(color);setPadding(0,dp(8),0,dp(16))})}
        label("BANK DEMO",12f,Color.rgb(160,113,48));label("Notifikasi untuk\npengujian UangKos",28f)
        label("Semua pesan dan nominal fiktif. Aplikasi ini tidak terhubung ke bank, rekening, atau layanan keuangan.",15f)
        for((kind,title) in listOf("valid" to "Kirim pembayaran Rp25.000","duplicate" to "Ulangi / perbarui event terakhir","failed" to "Kirim transaksi gagal","unknown" to "Kirim format tidak dikenal","otp" to "Kirim OTP dummy")) {
            layout.addView(Button(this).apply {text=title;isAllCaps=false;setOnClickListener {send(kind)}},LinearLayout.LayoutParams(-1,dp(56)).apply {bottomMargin=dp(10)})
        }
        status=TextView(this).apply {text="Aktifkan akses dan pilih Bank Demo di UangKos, lalu kirim pembayaran dummy.";textSize=13f;setPadding(0,dp(20),0,0);setTextColor(Color.rgb(100,123,106))}
        layout.addView(status)
        val scroll=ScrollView(this).apply {addView(layout,ViewGroup.LayoutParams(-1,-2));fitsSystemWindows=true}
        setContentView(scroll)
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(channelId,"Pembayaran dummy",NotificationManager.IMPORTANCE_DEFAULT).apply {description="Notifikasi fiktif untuk uji kelompok"})
    }
    private fun send(kind:String) {
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){pendingKind=kind;requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),100);return}
        post(kind)
    }
    @SuppressLint("MissingPermission")
    private fun post(kind:String) {
        val previous=prefs.getInt("lastId",100)
        val id=if(kind=="duplicate")previous else previous+1
        prefs.edit().putInt("lastId",id).apply()
        val text=when(kind){"failed"->"Pembayaran Rp25.000 di Kantin Kampus gagal.";"unknown"->"Transfer Rp25.000 berhasil.";"otp"->"OTP dummy 123456 untuk pengujian. Jangan gunakan OTP asli.";else->"Pembayaran Rp25.000 di Kantin Kampus berhasil. Ref: DEMO-$id"}
        val notification=Notification.Builder(this,channelId).setSmallIcon(R.drawable.ic_demo).setContentTitle("Bank Demo · data fiktif").setContentText(text).setStyle(Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setOnlyAlertOnce(kind=="duplicate").build()
        getSystemService(NotificationManager::class.java).notify(id,notification)
        status.text="Notifikasi dummy dikirim. Buka UangKos → Draf terdeteksi untuk memeriksa hasil. Pesan gagal, transfer, dan OTP harus diabaikan."
    }
    override fun onRequestPermissionsResult(requestCode:Int,permissions:Array<out String>,grantResults:IntArray) {
        super.onRequestPermissionsResult(requestCode,permissions,grantResults)
        if(requestCode==100&&grantResults.firstOrNull()==PackageManager.PERMISSION_GRANTED)pendingKind?.let {post(it)}
        else status.text="Izin notifikasi belum diberikan. Aplikasi tidak dapat mengirim notifikasi dummy."
        pendingKind=null
    }
}
