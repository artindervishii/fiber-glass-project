package com.fiberglassaa.corrections.api;

import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

public record ApproveTimeCorrectionRequest(@Nullable @Size(max = 500) String response) {
}
