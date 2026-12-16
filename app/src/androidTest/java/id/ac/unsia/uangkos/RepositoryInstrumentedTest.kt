package id.ac.unsia.uangkos

import android.test.AndroidTestCase
import id.ac.unsia.uangkos.data.Repository
import id.ac.unsia.uangkos.notifications.BankDemoParser
import org.json.JSONObject
import java.time.LocalDate

@Suppress("DEPRECATION")
class RepositoryInstrumentedTest:AndroidTestCase() {
    private lateinit var repo:Repository
    private val filename="uangkos-instrumented-test.db"
    private var permissionGranted=true
    override fun setUp(){super.setUp();context.deleteDatabase(filename);permissionGranted=true;repo=Repository(context,filename,{permissionGranted},{1000L})}
    override fun tearDown(){repo.close();context.deleteDatabase(filename);super.tearDown()}
    fun testDisabledDoesNotReadText() {
        assertFalse(repo.ingest(BankDemoParser.SOURCE_PACKAGE,"1",2000L){error("Must not read")})
        assertEquals(0,repo.snapshot().getJSONArray("drafts").length())
    }
    fun testConfirmIsAtomicAndIdempotent() {
        repo.configure(JSONObject("""{"enabled":true,"sourceEnabled":true,"disclosed":true}"""))
        repo.ingest(BankDemoParser.SOURCE_PACKAGE,"1",2000L){"Pembayaran Rp25.000 di Kantin Kampus berhasil."}
        val id=repo.snapshot().getJSONArray("drafts").getJSONObject(0).getString("id")
        val changes=JSONObject().put("amount",25000).put("category","makan").put("date",LocalDate.now().toString()).put("note","")
        repo.confirm(id,changes);repo.confirm(id,changes)
        val snapshot=repo.snapshot()
        assertEquals(1,snapshot.getJSONObject("state").getJSONArray("transactions").length())
        assertEquals("CONFIRMED",snapshot.getJSONArray("drafts").getJSONObject(0).getString("status"))
        assertFalse(snapshot.toString().contains("Kantin"))
    }
    fun testOffAfterEnablePreventsWrites() {
        repo.configure(JSONObject("""{"enabled":true,"sourceEnabled":true,"disclosed":true}"""))
        repo.configure(JSONObject("""{"enabled":false}"""))
        assertFalse(repo.ingest(BankDemoParser.SOURCE_PACKAGE,"1",2000L){error("Must not read")})
    }
    fun testRevokedThenRestoredAccessRequiresExplicitActivation() {
        repo.configure(JSONObject("""{"enabled":true,"sourceEnabled":true,"disclosed":true}"""))
        permissionGranted=false;repo.onAccessDisconnected();permissionGranted=true
        assertFalse(repo.snapshot().getJSONObject("notification").getBoolean("enabled"))
        assertFalse(repo.ingest(BankDemoParser.SOURCE_PACKAGE,"1",2000L){error("Must not read")})
    }
    fun testResetRejectsStaleNetworkCache() {
        val epoch=repo.generation();repo.reset()
        try {repo.cacheRate(JSONObject().put("rate",16500),epoch);fail("Old request must not recreate cache")}
        catch(_:IllegalArgumentException) { }
        assertTrue(repo.snapshot().isNull("rate"))
    }
    fun testRevisionConflictDoesNotOverwriteState() {
        val first=repo.snapshot();repo.save(first.getLong("revision"),first.getJSONObject("state").toString())
        try {repo.save(first.getLong("revision"),first.getJSONObject("state").toString());fail("Stale revision should fail")}
        catch(_:IllegalArgumentException) { }
    }
}
