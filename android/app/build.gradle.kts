plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The Gradle project lives in android/, the game sources one level up.
val repoRoot = rootDir.parentFile

android {
    namespace = "io.github.fallenarch.clawd"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.fallenarch.clawd"
        minSdk = 29
        targetSdk = 36
        // Bumped with each release. Android refuses to install a lower versionCode
        // over an installed app, so the update pill can always land on top.
        versionCode = 9
        versionName = "1.9.0"
    }

    signingConfigs {
        // A debug keystore kept in the project so the build works even where
        // ~/.android is not writable, and so CI produces APKs with the same
        // signature as local ones (installs can update each other).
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
            // Release builds reuse the same key until a real one is provided,
            // so a signed release can always upgrade the installed app.
            signingConfig = signingConfigs.getByName("dev")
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
