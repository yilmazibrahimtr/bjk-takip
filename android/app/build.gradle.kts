plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val seyirPreview = providers.gradleProperty("seyirPreview").orNull == "true"

android {
    namespace = "com.bjk.takip"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.tamga.otag"
        minSdk = 26
        targetSdk = 34
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "4.35"
        testInstrumentationRunner = "com.bjk.takip.WidgetSmoke"
        manifestPlaceholders["tamgaShareEnabled"] = !seyirPreview
    }

    // Telefondaki TAMGA ile aynı imza: CI'da gizli ayardan gelen anahtar dosyası (yoksa varsayılan debug anahtarı)
    val tamgaKeystore = System.getenv("TAMGA_KEYSTORE")?.let { file(it) }?.takeIf { it.exists() }
    signingConfigs {
        if (tamgaKeystore != null) create("tamga") {
            storeFile = tamgaKeystore
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        getByName("debug") {
            if (tamgaKeystore != null) signingConfig = signingConfigs.getByName("tamga")
            if (seyirPreview) {
                applicationIdSuffix = ".seyirpreview"
                resValue("string", "app_name", "TAMGA SEYİR Test")
            }
        }
        getByName("release") { isMinifyEnabled = false }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core:1.13.1")
    implementation("com.google.mlkit:genai-prompt:1.0.0-beta5")
    implementation("com.google.mlkit:text-recognition-korean:16.0.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
    implementation("com.google.android.gms:play-services-auth:21.3.0")
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("androidx.exifinterface:exifinterface:1.3.7")
    implementation("androidx.health.connect:connect-client:1.1.0")
}
