package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.IntegrationTest;
import com.fiberglassaa.TestData;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@Transactional
class EmployeeDirectoryTest {

    @Autowired
    EmployeeDirectory employees;

    @Autowired
    TestData data;

    @Test
    void returnsTimeZoneAndHolidayRegion() {
        String number = TestData.unique("DIR-1");
        UUID id = data.employee(number);

        EmployeeInfo info = employees.get(id);

        assertThat(info.timeZone()).isEqualTo(ZoneId.of("Europe/Berlin"));
        assertThat(info.holidayRegion()).isEqualTo("DE-SN");
        assertThat(info.workScheduleId()).isEqualTo(TestData.DEFAULT_SCHEDULE);
        assertThat(info.displayName()).isEqualTo("Test " + number);
        // 23:30 UTC on 29 Nov is already 30 Nov in Berlin.
        Clock lateEvening = Clock.fixed(Instant.parse("2026-11-29T23:30:00Z"), ZoneOffset.UTC);
        assertThat(info.today(lateEvening)).isEqualTo(LocalDate.of(2026, 11, 30));
    }

    @Test
    void unknownEmployeeIsNotFound() {
        assertThatThrownBy(() -> employees.get(UUID.randomUUID()))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).code()).isEqualTo(ErrorCode.NOT_FOUND);
    }

    @Test
    void batchLookupsSkipUnknownIdsAndListActiveEmployees() {
        String activeNumber = TestData.unique("DIR-2");
        UUID active = data.employee(activeNumber);
        UUID inactive = data.employee(TestData.unique("DIR-3"), TestData.DEFAULT_SCHEDULE, "DE-SN", false);

        assertThat(employees.refs(List.of(active, inactive, UUID.randomUUID()))).containsOnlyKeys(active, inactive);
        assertThat(employees.refs(List.of(active)).get(active).employeeNumber()).isEqualTo(activeNumber);
        assertThat(employees.activeEmployeeIds()).contains(active).doesNotContain(inactive);
    }
}
