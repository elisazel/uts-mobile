package id.ac.unsia.uangkos

import id.ac.unsia.uangkos.notifications.BankDemoParser
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test

class BankDemoParserTest {
    @Test fun sharedFixturesRejectOtpTransfersAndInvalidAmounts() {
        val stream=javaClass.classLoader!!.getResourceAsStream("notifications.json")!!
        val fixtures=JSONArray(stream.bufferedReader().use { it.readText() })
        for(i in 0 until fixtures.length()) {
            val fixture=fixtures.getJSONObject(i)
            val actual=BankDemoParser.parse(fixture.getString("text"))?.amount
            val expected=if(fixture.isNull("amount")) null else fixture.getLong("amount")
            assertEquals(fixture.getString("text"),expected,actual)
        }
    }
    @Test fun referencesAreRecognizedWithoutPersistingMerchantText() {
        val p=BankDemoParser.parse("Pembayaran Rp25.000 di Kantin Kampus berhasil. Ref: DEMO-2")!!
        assertEquals(25000L,p.amount)
        assertEquals("DEMO-2",p.reference)
    }
}
