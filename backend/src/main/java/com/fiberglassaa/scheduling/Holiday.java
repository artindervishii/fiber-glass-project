package com.fiberglassaa.scheduling;

import java.time.LocalDate;

/** A public holiday in a region. */
public record Holiday(LocalDate date, String name) {
}
