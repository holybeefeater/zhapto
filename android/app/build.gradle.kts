plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.zhapto.android"
    compileSdk = 35
    defaultConfig {
        applicationId = "app.zhapto.android"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "0.2.0"
    }
    buildFeatures { buildConfig = true }
    // lite: bubble + share only. Sideloaded apps that declare an accessibility service are blocked by Google Play
    // Protect's enhanced fraud protection in India, so the downloadable build leaves the live reader out.
    // full: adds the live reader; meant for Google Play, where it needs the accessibility declaration.
    flavorDimensions += "edition"
    productFlavors {
        create("lite") { dimension = "edition"; versionNameSuffix = "-lite" }
        create("full") { dimension = "edition" }
    }
    signingConfigs {
        create("release") {
            val ks = System.getenv("ZHAPTO_KEYSTORE")
            if (ks != null) {
                storeFile = file(ks)
                storePassword = System.getenv("ZHAPTO_KEYSTORE_PASSWORD")
                keyAlias = "zhapto"
                keyPassword = System.getenv("ZHAPTO_KEYSTORE_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            if (System.getenv("ZHAPTO_KEYSTORE") != null) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    testOptions { unitTests.isReturnDefaultValues = true }
}

dependencies {
    // On-device text recognition; the model is delivered by Google Play services, nothing is sent anywhere.
    implementation("com.google.android.gms:play-services-mlkit-text-recognition:19.0.1")
    testImplementation("junit:junit:4.13.2")
}
