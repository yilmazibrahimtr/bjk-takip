plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 2.62: gerçekçi 3B widget ikonları depoda base64 metin durur (snapshot yalnız UTF-8 taşır);
// derlemede drawable-nodpi webp olarak çözülür.
val widgetIconRes = layout.buildDirectory.dir("generated/widgetIcons/res")
val decodeWidgetIcons by tasks.registering {
    inputs.dir(layout.projectDirectory.dir("src/main/res-b64"))
    outputs.dir(widgetIconRes)
    doLast {
        val out = widgetIconRes.get().asFile.resolve("drawable-nodpi")
        out.mkdirs()
        layout.projectDirectory.dir("src/main/res-b64").asFile
            .listFiles { f -> f.extension == "b64" }?.forEach { f ->
                out.resolve(f.nameWithoutExtension)
                    .writeBytes(java.util.Base64.getMimeDecoder().decode(f.readText()))
            }
    }
}
tasks.matching { it.name.contains("merge") && it.name.contains("Resources") }
    .configureEach { dependsOn(decodeWidgetIcons) }

val seyirPreview = providers.gradleProperty("seyirPreview").orNull == "true"

android {
    namespace = "com.bjk.takip"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.tamga.otag"
        minSdk = 26
        targetSdk = 34
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "2.62"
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

    sourceSets { getByName("main") { res.srcDir(widgetIconRes) } }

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
