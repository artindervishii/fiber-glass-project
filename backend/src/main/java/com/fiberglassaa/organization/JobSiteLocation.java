package com.fiberglassaa.organization;

import com.fiberglassaa.common.api.IdName;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** A job site with its project and where it is, for maps. {@code address}: street, postal code and city. */
public record JobSiteLocation(UUID id, String name, IdName project, @Nullable Double latitude,
                              @Nullable Double longitude, @Nullable String address) {
}
