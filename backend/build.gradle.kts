plugins {
    java
    id("org.springframework.boot") version "4.2.0"
    id("io.spring.dependency-management") version "1.1.7"
}

group = "com.fiberglassaa"
version = "0.0.1-SNAPSHOT"
description = "fiberglass-aa workforce backend"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(25)
    }
}

repositories {
    mavenCentral()
}

val springdocVersion = "3.2.1"

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-flyway")
    implementation("org.springframework.boot:spring-boot-starter-mail")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-security-oauth2-resource-server")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    implementation("org.flywaydb:flyway-database-postgresql")
    implementation("org.springdoc:springdoc-openapi-starter-webmvc-ui:$springdocVersion")
    // Report files: streaming XLSX writer and PDF tables (both Apache-2.0).
    implementation("org.dhatim:fastexcel:0.20.3")
    implementation("org.apache.pdfbox:pdfbox:3.0.8")
    runtimeOnly("org.postgresql:postgresql")

    testImplementation("org.springframework.boot:spring-boot-starter-actuator-test")
    testImplementation("org.springframework.boot:spring-boot-starter-data-jpa-test")
    testImplementation("org.springframework.boot:spring-boot-starter-flyway-test")
    testImplementation("org.springframework.boot:spring-boot-starter-security-oauth2-resource-server-test")
    testImplementation("org.springframework.boot:spring-boot-starter-security-test")
    testImplementation("org.springframework.boot:spring-boot-starter-validation-test")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.springframework.boot:spring-boot-testcontainers")
    testImplementation("org.testcontainers:testcontainers-junit-jupiter")
    testImplementation("org.testcontainers:testcontainers-postgresql")
    testImplementation("com.icegreen:greenmail:2.1.15")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

// Local runs use the dev profile unless SPRING_PROFILES_ACTIVE says otherwise.
tasks.bootRun {
    systemProperty("spring.profiles.active", System.getenv("SPRING_PROFILES_ACTIVE") ?: "dev")
}

tasks.bootJar {
    archiveFileName = "app.jar"
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.compilerArgs.addAll(listOf("-parameters", "-Xlint:deprecation"))
}

tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    maxHeapSize = "768m"
    systemProperty("file.encoding", "UTF-8")
}

tasks.test {
    useJUnitPlatform {
        excludeTags("openapi-export")
    }
}

// Boots the application against a Testcontainers PostgreSQL and writes the springdoc
// output to the mobile app, where `npm run api:types` turns it into TypeScript types.
val exportOpenApi by tasks.registering(Test::class) {
    description = "Writes /v3/api-docs to ../mobile/src/api/openapi.json"
    group = "documentation"
    testClassesDirs = sourceSets.test.get().output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform {
        includeTags("openapi-export")
    }
    systemProperty(
        "openapi.output",
        layout.projectDirectory.file("../mobile/src/api/openapi.json").asFile.absolutePath,
    )
    outputs.upToDateWhen { false }
}
