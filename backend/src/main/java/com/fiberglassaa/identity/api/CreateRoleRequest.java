package com.fiberglassaa.identity.api;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.jspecify.annotations.Nullable;

public record CreateRoleRequest(
        @Schema(example = "SITE_LEAD") @NotBlank @Size(max = 50) @Pattern(regexp = "^[A-Z][A-Z0-9_]*$") String code,
        @NotBlank @Size(max = 100) String name,
        @Nullable @Size(max = 500) String description,
        @NotNull List<@NotBlank String> permissions) {
}
