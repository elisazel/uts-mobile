package id.ac.unsia.uangkos

import android.app.Application
import id.ac.unsia.uangkos.data.Repository

class UangKosApp:Application() {
    val repository:Repository by lazy { Repository(this) }
}
