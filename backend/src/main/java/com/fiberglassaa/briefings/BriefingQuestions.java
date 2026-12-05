package com.fiberglassaa.briefings;

import com.fiberglassaa.briefings.api.BriefingAnswer;
import com.fiberglassaa.briefings.api.BriefingOption;
import com.fiberglassaa.briefings.api.BriefingOptionRequest;
import com.fiberglassaa.briefings.api.BriefingQuestion;
import com.fiberglassaa.briefings.api.BriefingQuestionRequest;
import com.fiberglassaa.briefings.api.MyBriefingQuestion;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.FieldErrorCode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Comprehension questions: stored as JSON on the briefing, written from requests (the server assigns the IDs) and
 * used to check a recipient's answers. The correct option never leaves the dashboard.
 */
@Component
class BriefingQuestions {

    /** A question as stored. */
    record Stored(UUID id, String text, List<StoredOption> options, UUID correctOptionId) {
    }

    record StoredOption(UUID id, String text) {
    }

    private static final TypeReference<List<Stored>> STORED_LIST = new TypeReference<>() {
    };

    private final JsonMapper json;

    BriefingQuestions(JsonMapper json) {
        this.json = json;
    }

    List<Stored> read(String stored) {
        return json.readValue(stored, STORED_LIST);
    }

    String write(List<Stored> questions) {
        return json.writeValueAsString(questions);
    }

    /**
     * Questions from a request with new IDs. Each needs its correct option, by the id of one of its options or by
     * index: VALIDATION_FAILED on {@code questions[i].correctOptionId} (REQUIRED or INVALID) otherwise.
     */
    static List<Stored> fromRequest(@Nullable List<BriefingQuestionRequest> requests) {
        if (requests == null) {
            return List.of();
        }
        List<Stored> result = new ArrayList<>(requests.size());
        for (int i = 0; i < requests.size(); i++) {
            BriefingQuestionRequest request = requests.get(i);
            List<BriefingOptionRequest> options = request.options();
            int correct = correctIndex(request, "questions[" + i + "].correctOptionId");
            List<StoredOption> stored = new ArrayList<>(options.size());
            UUID correctId = null;
            for (int o = 0; o < options.size(); o++) {
                StoredOption option = new StoredOption(UUID.randomUUID(), options.get(o).text().strip());
                stored.add(option);
                if (o == correct) {
                    correctId = option.id();
                }
            }
            result.add(new Stored(UUID.randomUUID(), request.text().strip(), List.copyOf(stored), correctId));
        }
        return List.copyOf(result);
    }

    private static int correctIndex(BriefingQuestionRequest request, String field) {
        List<BriefingOptionRequest> options = request.options();
        if (request.correctOptionId() != null) {
            for (int o = 0; o < options.size(); o++) {
                if (request.correctOptionId().equals(options.get(o).id())) {
                    return o;
                }
            }
            throw ApiException.invalidField(field, FieldErrorCode.INVALID);
        }
        if (request.correctOptionIndex() == null) {
            throw ApiException.invalidField(field, FieldErrorCode.REQUIRED);
        }
        if (request.correctOptionIndex() >= options.size()) {
            throw ApiException.invalidField(field, FieldErrorCode.INVALID);
        }
        return request.correctOptionIndex();
    }

    /** One error per question answered wrongly or not at all: {@code answers.<questionId>} INCORRECT. */
    static List<ApiFieldError> wrongAnswers(List<Stored> questions, @Nullable List<BriefingAnswer> answers) {
        Map<UUID, UUID> given = new HashMap<>();
        if (answers != null) {
            answers.forEach(answer -> given.putIfAbsent(answer.questionId(), answer.optionId()));
        }
        List<ApiFieldError> errors = new ArrayList<>();
        for (Stored question : questions) {
            if (!question.correctOptionId().equals(given.get(question.id()))) {
                errors.add(new ApiFieldError("answers." + question.id(), FieldErrorCode.INCORRECT));
            }
        }
        return errors;
    }

    /** As managers see it; the correct option only for {@code withAnswer}. */
    static BriefingQuestion toResponse(Stored question, boolean withAnswer) {
        return new BriefingQuestion(question.id(), question.text(), options(question),
                withAnswer ? question.correctOptionId() : null);
    }

    /** As recipients see it: never the correct option. */
    static MyBriefingQuestion toRecipientView(Stored question) {
        return new MyBriefingQuestion(question.id(), question.text(), options(question));
    }

    private static List<BriefingOption> options(Stored question) {
        return question.options().stream().map(option -> new BriefingOption(option.id(), option.text())).toList();
    }
}
