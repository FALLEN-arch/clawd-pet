plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The Gradle project lives in android/, the game sources one level up.
val repoRoot = rootDir.parentFile

android {
    namespace = "io.github.ravindu644.clawd"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.ravindu644.clawd"
        minSdk = 29
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
    }

    signingConfigs {
        // A debug keystore kept in the project so the build works even where
        // ~/.android is not writable. Generated once; see android/.gitignore.
        create("dev") {
            storeFile = rootDir.resolve("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("dev")
        }
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

// Rebuilds dist/clawd.html from src/ (needs `node` on PATH and `npm install` done),
// then drops it into the APK's assets. Everything stays fully offline from there.
val buildWeb by tasks.registering(Exec::class) {
    workingDir = repoRoot
    commandLine("node", "build.mjs")
    inputs.files(fileTree(repoRoot.resolve("src")))
    outputs.file(repoRoot.resolve("dist/clawd.html"))
}

val copyWeb by tasks.registering(Copy::class) {
    dependsOn(buildWeb)
    from(repoRoot.resolve("dist/clawd.html"))
    into(layout.projectDirectory.dir("src/main/assets"))
    rename { "clawd.html" }
}

tasks.named("preBuild") { dependsOn(copyWeb) }
