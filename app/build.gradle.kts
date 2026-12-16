import java.util.Properties

plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
val localConfig=Properties().apply { rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }
fun quoted(value: String)="\""+value.replace("\\","\\\\").replace("\"","\\\"").replace("\n","")+"\""
android {
    namespace="id.ac.unsia.uangkos"
    compileSdk=35
    defaultConfig {
        applicationId="id.ac.unsia.uangkos"
        minSdk=26; targetSdk=35
        versionCode=1; versionName="1.0.0"
        testInstrumentationRunner="android.test.InstrumentationTestRunner"
        buildConfigField("String","AI_CLIENT_TOKEN",quoted(localConfig.getProperty("ai.clientToken","")))
    }
    buildTypes {
        debug { buildConfigField("String","AI_BASE_URL",quoted(localConfig.getProperty("ai.debugBaseUrl","http://10.0.2.2:8787"))) }
        release {
            isMinifyEnabled=false
            buildConfigField("String","AI_BASE_URL",quoted(localConfig.getProperty("ai.releaseBaseUrl","")))
        }
    }
    buildFeatures { buildConfig=true }
    compileOptions { sourceCompatibility=JavaVersion.VERSION_17; targetCompatibility=JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget="17" }
    sourceSets.getByName("test").resources.srcDir(rootProject.file("fixtures"))
}
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
