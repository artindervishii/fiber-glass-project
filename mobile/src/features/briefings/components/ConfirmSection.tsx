import { CloudOff, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useErrorMessage } from '@/api';
import { AppButton, InlineBanner, ListGroup, RadioRow, showToast, Text } from '@/components';
import { FieldMessage } from '@/features/hours/components/FieldMessage';
import { useOfflineStore } from '@/offline/store';
import { useTheme } from '@/theme';

import { useConfirmBriefing } from '../api';
import {
  confirmRequest,
  incorrectQuestions,
  unansweredQuestions,
  withAnswer,
  type Answers,
} from '../confirmation';
import type { MyBriefingDetailResponse } from '../types';
import { CheckboxRow } from './CheckboxRow';

type Mark = 'required' | 'incorrect';

/**
 * The confirmation at the end of a pending briefing: its comprehension questions (one radio list each,
 * wrong answers marked from the server's `INCORRECT` field errors) or, without questions, one checkbox. One
 * primary button; a connection is needed.
 */
export function ConfirmSection({ briefing }: { briefing: MyBriefingDetailResponse }) {
  const theme = useTheme();
  const { t } = useTranslation('briefings');
  const describeError = useErrorMessage();
  const online = useOfflineStore((s) => s.online);
  const confirm = useConfirmBriefing(briefing.id);
  const [answers, setAnswers] = useState<Answers>({});
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [checked, setChecked] = useState(false);
  const [checkboxMissing, setCheckboxMissing] = useState(false);
  const questions = briefing.questions;
  const total = questions.length;
  // Questions still marked wrong: changing an answer clears its mark, and the summary counts down with it.
  const wrongCount = Object.values(marks).filter((mark) => mark === 'incorrect').length;

  const choose = (questionId: string, optionId: string) => {
    setAnswers((current) => withAnswer(current, questionId, optionId));
    setMarks(({ [questionId]: _cleared, ...rest }) => rest);
  };

  const submit = async () => {
    if (total > 0) {
      const missing = unansweredQuestions(questions, answers);
      if (missing.length > 0) {
        setMarks(Object.fromEntries(missing.map((id) => [id, 'required' as const])));
        return;
      }
    } else if (!checked) {
      setCheckboxMissing(true);
      return;
    }
    try {
      await confirm.mutateAsync(confirmRequest(questions, answers));
      showToast({ tone: 'success', message: t('confirm.success') });
    } catch (error) {
      const wrong = incorrectQuestions(error);
      if (wrong) {
        setMarks(Object.fromEntries(wrong.map((id) => [id, 'incorrect' as const])));
      } else {
        showToast({ tone: 'error', message: describeError(error) });
      }
    }
  };

  return (
    <View style={{ gap: theme.space[16] }} testID="briefing-confirm">
      <View style={{ gap: theme.space[4] }}>
        <Text variant="headingTitle" accessibilityRole="header">
          {t('confirm.title')}
        </Text>
        {total > 0 ? (
          <Text variant="bodyDefault" color="textSecondary">
            {t('confirm.questionsIntro')}
          </Text>
        ) : null}
      </View>

      {wrongCount > 0 ? (
        <InlineBanner
          tone="danger"
          title={t('confirm.incorrectSummary', { count: wrongCount })}
          testID="briefing-incorrect-summary"
        />
      ) : null}

      {questions.map((question, index) => {
        const mark = marks[question.id];
        return (
          <View key={question.id} style={{ gap: theme.space[8] }} testID={`briefing-question-${question.id}`}>
            <Text variant="labelCaption" color="textSecondary">
              {t('confirm.question', { number: index + 1, total })}
            </Text>
            <Text variant="titleRow">{question.text}</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel={question.text}>
              <ListGroup>
                {question.options.map((option) => (
                  <RadioRow
                    key={option.id}
                    label={option.text}
                    selected={answers[question.id] === option.id}
                    onPress={() => choose(question.id, option.id)}
                    testID={`briefing-option-${option.id}`}
                  />
                ))}
              </ListGroup>
            </View>
            {mark ? (
              <FieldMessage
                message={mark === 'incorrect' ? t('confirm.incorrect') : t('confirm.required')}
                testID={`briefing-question-${question.id}-${mark}`}
              />
            ) : null}
          </View>
        );
      })}

      {total === 0 ? (
        <View style={{ gap: theme.space[8] }}>
          <CheckboxRow
            label={t('confirm.checkbox')}
            checked={checked}
            invalid={checkboxMissing && !checked}
            onChange={(next) => {
              setChecked(next);
              if (next) setCheckboxMissing(false);
            }}
            testID="briefing-checkbox"
          />
          {checkboxMissing && !checked ? <FieldMessage message={t('confirm.checkboxRequired')} /> : null}
        </View>
      ) : null}

      {!online ? (
        <InlineBanner tone="offline" icon={CloudOff} title={t('confirm.offline')} testID="briefing-offline" />
      ) : null}

      <AppButton
        label={t('confirm.submit')}
        icon={ShieldCheck}
        onPress={submit}
        loading={confirm.isPending}
        disabled={!online}
        testID="briefing-submit"
      />
    </View>
  );
}
