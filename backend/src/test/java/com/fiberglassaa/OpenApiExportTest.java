package com.fiberglassaa;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Writes the OpenAPI document to the path in system property {@code openapi.output}.
 * Run with {@code ./gradlew exportOpenApi}; excluded from {@code test}.
 */
@IntegrationTest
@Tag("openapi-export")
class OpenApiExportTest {

    @Autowired
    MockMvc mvc;

    @Test
    void exportOpenApiDocument() throws Exception {
        String output = System.getProperty("openapi.output");
        assertThat(output).as("system property openapi.output").isNotBlank();

        byte[] body = mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        String json = new String(body, StandardCharsets.UTF_8).replace("\r\n", "\n").strip() + "\n";
        assertThat(json).contains("\"/api/v1/auth/login\"");

        Path target = Path.of(output);
        Files.createDirectories(target.getParent());
        Files.writeString(target, json, StandardCharsets.UTF_8);
    }
}
