package com.fiberglassaa.attendance;

import com.fiberglassaa.attendance.api.AttendanceEventResponse;
import com.fiberglassaa.attendance.api.EventResolution;
import com.fiberglassaa.attendance.api.LocationResponse;
import com.fiberglassaa.common.api.EmployeeRef;
import com.fiberglassaa.common.api.JobSiteRef;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** Entity → DTO mapping for the attendance module. */
final class AttendanceMapper {

    private AttendanceMapper() {
    }

    static LocationResponse location(AttendanceEvent event) {
        return new LocationResponse(event.getLocationStatus(), event.getLatitude(), event.getLongitude(),
                event.getAccuracyMeters(), event.getAddress());
    }

    static AttendanceEventResponse event(AttendanceEvent event, EmployeeRef employee, Map<UUID, JobSiteRef> jobSites,
                                         Map<UUID, String> userNames) {
        UUID jobSiteId = event.getJobSiteId();
        return new AttendanceEventResponse(event.getId(), employee, event.getClientEventId(), event.getType(),
                event.getOccurredAt(), event.getReceivedAt(), event.getClientSentAt(), event.getClockSkewSeconds(),
                event.getTimeZone(), jobSiteId == null ? null : jobSites.get(jobSiteId),
                event.getLocationStatus() == null ? null : location(event), event.getDeviceId(), event.getStatus(),
                event.getCode(), event.getVoidsClientEventId(), resolution(event, userNames));
    }

    private static @Nullable EventResolution resolution(AttendanceEvent event, Map<UUID, String> userNames) {
        if (event.getResolutionDecision() == null || event.getResolvedAt() == null) {
            return null;
        }
        UUID resolvedBy = event.getResolvedByUserId();
        return new EventResolution(event.getResolutionDecision(), event.getResolutionCorrectedAt(),
                event.getResolutionNote(), event.getResolvedAt(), resolvedBy == null ? null : userNames.get(resolvedBy));
    }
}
