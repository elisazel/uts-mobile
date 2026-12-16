package id.ac.unsia.uangkos

import org.junit.Assert.*
import org.junit.Test

class WebViewCompatibilityTest {
    @Test fun oldOrMissingWebViewRequiresUpdate() {
        assertFalse(WebViewCompatibility.supported(null))
        assertFalse(WebViewCompatibility.supported("61.0.3163.98"))
        assertFalse(WebViewCompatibility.supported("99.0.0"))
        assertTrue(WebViewCompatibility.supported("100.0.0"))
        assertTrue(WebViewCompatibility.supported("159.0.8154.107"))
    }
}
