plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace="id.ac.unsia.bankdemo"
    compileSdk=35
    defaultConfig {applicationId="id.ac.unsia.bankdemo";minSdk=26;targetSdk=35;versionCode=1;versionName="1.0.0"}
    compileOptions {sourceCompatibility=JavaVersion.VERSION_17;targetCompatibility=JavaVersion.VERSION_17}
    kotlinOptions {jvmTarget="17"}
}
