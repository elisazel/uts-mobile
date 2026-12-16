package id.ac.unsia.uangkos

object WebViewCompatibility {
    const val MINIMUM_MAJOR=100
    fun supported(versionName:String?):Boolean=(versionName?.substringBefore('.')?.toIntOrNull()?:0)>=MINIMUM_MAJOR
}
