package com.fiberglassaa.briefings;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.briefings.BriefingQuestions.Stored;
import com.fiberglassaa.briefings.api.BriefingAnswer;
import com.fiberglassaa.briefings.api.BriefingOptionRequest;
import com.fiberglassaa.briefings.api.BriefingQuestionRequest;
import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ApiFieldError;
import com.fiberglassaa.common.error.FieldErrorCode;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class BriefingQuestionsTest {

    private static final UUID CLIENT_OPTION = UUID.randomUUID();

    private static BriefingQuestionRequest question(UUID correctId, Integer correctIndex) {
        return new BriefingQuestionRequest(null, "What do you do first?",
                List.of(new BriefingOptionRequest(null, "Carry on"), new BriefingOptionRequest(CLIENT_OPTION, "Stop work"),
                        new BriefingOptionRequest(null, "Call home")), correctId, correctIndex);
    }

    @Test
    void theServerAssignsIdsAndKeepsTheMarkedOptionCorrect() {
        Stored byId = BriefingQuestions.fromRequest(List.of(question(CLIENT_OPTION, null))).getFirst();
        Stored byIndex = BriefingQuestions.fromRequest(List.of(question(null, 1))).getFirst();

        for (Stored stored : List.of(byId, byIndex)) {
            assertThat(stored.options()).hasSize(3);
            assertThat(stored.options()).extracting(BriefingQuestions.StoredOption::id).doesNotContain(CLIENT_OPTION);
            assertThat(stored.correctOptionId()).isEqualTo(stored.options().get(1).id());
        }
    }

    @Test
    void aQuestionNeedsAValidCorrectOption() {
        assertThatThrownBy(() -> BriefingQuestions.fromRequest(List.of(question(null, null))))
                .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.fieldErrors())
                        .containsExactly(new ApiFieldError("questions[0].correctOptionId", FieldErrorCode.REQUIRED)));
        assertThatThrownBy(() -> BriefingQuestions.fromRequest(List.of(question(UUID.randomUUID(), null))))
                .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.fieldErrors())
                        .containsExactly(new ApiFieldError("questions[0].correctOptionId", FieldErrorCode.INVALID)));
        assertThatThrownBy(() -> BriefingQuestions.fromRequest(List.of(question(null, 3))))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void everyWrongOrMissingAnswerIsReportedPerQuestion() {
        List<Stored> questions = BriefingQuestions.fromRequest(List.of(question(null, 1), question(null, 0)));
        Stored first = questions.get(0);
        Stored second = questions.get(1);

        assertThat(BriefingQuestions.wrongAnswers(questions, List.of(
                new BriefingAnswer(first.id(), first.correctOptionId()),
                new BriefingAnswer(second.id(), second.correctOptionId())))).isEmpty();
        assertThat(BriefingQuestions.wrongAnswers(questions, List.of(
                new BriefingAnswer(first.id(), first.options().get(0).id()))))
                .containsExactly(new ApiFieldError("answers." + first.id(), FieldErrorCode.INCORRECT),
                        new ApiFieldError("answers." + second.id(), FieldErrorCode.INCORRECT));
        assertThat(BriefingQuestions.wrongAnswers(List.of(), null)).isEmpty();
    }

    @Test
    void recipientsNeverSeeTheCorrectOption() {
        Stored stored = BriefingQuestions.fromRequest(List.of(question(null, 1))).getFirst();
        assertThat(BriefingQuestions.toResponse(stored, false).correctOptionId()).isNull();
        assertThat(BriefingQuestions.toResponse(stored, true).correctOptionId()).isEqualTo(stored.correctOptionId());
        assertThat(BriefingQuestions.toRecipientView(stored).options()).hasSize(3);
    }

    @Test
    void questionsSurviveTheJsonRoundTrip() {
        BriefingQuestions codec = new BriefingQuestions(JsonMapper.builder().build());
        List<Stored> questions = BriefingQuestions.fromRequest(List.of(question(null, 2)));
        assertThat(codec.read(codec.write(questions))).isEqualTo(questions);
    }
}
