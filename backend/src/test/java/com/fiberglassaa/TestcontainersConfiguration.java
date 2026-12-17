package com.fiberglassaa;

import org.springframework.boot.jdbc.autoconfigure.JdbcConnectionDetails;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * One PostgreSQL 18 container per test JVM, shared by every Spring test context.
 *
 * <p>The container starts once, when this class is first used, and is deliberately not a Spring bean: Spring Boot
 * closes container beans when their context closes ({@code @DirtiesContext}, or a context evicted from the test
 * context cache), which would leave every other cached context pointing at a stopped database. Spring only gets the
 * connection details. Testcontainers' Ryuk removes the container when the JVM exits. Reuse stays off, so test runs
 * in parallel worktrees each get their own database.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(DockerImageName.parse("postgres:18"));

    static {
        POSTGRES.start();
    }

    @Bean
    JdbcConnectionDetails postgresConnectionDetails() {
        return new JdbcConnectionDetails() {
            @Override
            public String getUsername() {
                return POSTGRES.getUsername();
            }

            @Override
            public String getPassword() {
                return POSTGRES.getPassword();
            }

            @Override
            public String getJdbcUrl() {
                return POSTGRES.getJdbcUrl();
            }

            @Override
            public String getDriverClassName() {
                return POSTGRES.getDriverClassName();
            }
        };
    }
}
