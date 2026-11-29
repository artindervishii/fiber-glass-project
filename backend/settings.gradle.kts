plugins {
    // Downloads the JDK requested by the toolchain (Java 25) when it is not installed.
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

rootProject.name = "backend"
