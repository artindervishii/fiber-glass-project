package com.fiberglassaa.common.openapi;

import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.ApiProblem;
import io.swagger.v3.core.converter.ModelConverters;
import io.swagger.v3.core.converter.ResolvedSchema;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import java.util.List;
import java.util.Map;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** OpenAPI metadata, Bearer security scheme and the shared problem responses. */
@Configuration(proxyBeanMethods = false)
public class OpenApiConfig {

    public static final String BEARER = "bearerAuth";
    private static final String PROBLEM_REF = "#/components/schemas/Problem";

    @Bean
    OpenAPI fiberglassOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("fiberglass-aa API")
                        .version("v1")
                        .description("""
                                Workforce API for the fiberglass-aa employee app and the future admin dashboard.
                                Instants are ISO-8601 UTC, dates YYYY-MM-DD, durations integer minutes.
                                Errors are application/problem+json; map `code` to localized text, never show `detail`.
                                Fields that may be absent are omitted from responses rather than sent as null."""))
                .components(new Components().addSecuritySchemes(BEARER, new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP)
                        .scheme("bearer")
                        .bearerFormat("JWT")))
                .servers(List.of(new Server().url("/").description("Same host as the API docs")))
                .addSecurityItem(new SecurityRequirement().addList(BEARER));
    }

    /** Registers the Problem schema and adds 4XX/5XX problem responses to every operation. */
    @Bean
    OpenApiCustomizer problemResponsesCustomizer() {
        return openApi -> {
            ResolvedSchema resolved = ModelConverters.getInstance()
                    .resolveAsResolvedSchema(new io.swagger.v3.core.converter.AnnotatedType(ApiProblem.class));
            Map<String, Schema> referenced = resolved.referencedSchemas;
            if (openApi.getComponents() == null) {
                openApi.setComponents(new Components());
            }
            // Resolved outside springdoc's converter chain, so apply the required rule here.
            RequiredPropertiesModelConverter.markRequired(resolved.schema, ApiProblem.class);
            Schema<?> fieldError = referenced.get("FieldError");
            if (fieldError != null) {
                RequiredPropertiesModelConverter.markRequired(fieldError, ApiFieldError.class);
            }
            referenced.forEach(openApi.getComponents()::addSchemas);
            openApi.getComponents().addSchemas("Problem", resolved.schema);
            if (openApi.getPaths() == null) {
                return;
            }
            openApi.getPaths().values().forEach(path -> path.readOperations().forEach(operation -> {
                ApiResponses responses = operation.getResponses();
                responses.addApiResponse("4XX", problemResponse("Client error (see `code`)."));
                responses.addApiResponse("5XX", problemResponse("Server error."));
            }));
        };
    }

    private static ApiResponse problemResponse(String description) {
        return new ApiResponse()
                .description(description)
                .content(new Content().addMediaType("application/problem+json",
                        new MediaType().schema(new Schema<>().$ref(PROBLEM_REF))));
    }
}
