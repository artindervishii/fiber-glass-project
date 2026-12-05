package com.fiberglassaa.briefings.api;

import java.util.List;
import java.util.UUID;

/** A comprehension question as recipients see it: without the correct answer. */
public record MyBriefingQuestion(UUID id, String text, List<BriefingOption> options) {
}
