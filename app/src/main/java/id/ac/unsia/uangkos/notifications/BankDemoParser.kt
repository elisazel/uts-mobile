package id.ac.unsia.uangkos.notifications

object BankDemoParser {
    const val SOURCE_PACKAGE="id.ac.unsia.bankdemo"
    private val forbidden=Regex("\\b(?:otp|password|kode|pin)\\b",RegexOption.IGNORE_CASE)
    private val pattern=Regex("^Pembayaran Rp([1-9]\\d{0,2}(?:\\.\\d{3})+|[1-9]\\d*)(?:,00)? di [^\\n]{1,60}? berhasil\\.(?: Ref: ([A-Z0-9-]{1,40}))?$")
    data class Parsed(val amount:Long,val reference:String?)
    fun parse(text:String?):Parsed? {
        if(text==null||text.length>500||forbidden.containsMatchIn(text))return null
        val match=pattern.matchEntire(text.trim())?:return null
        val amount=match.groupValues[1].replace(".","").toLongOrNull()?:return null
        if(amount !in 1..999999999999L)return null
        return Parsed(amount,match.groupValues[2].takeIf { it.isNotEmpty() })
    }
}
