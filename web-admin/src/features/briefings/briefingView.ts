import type { ChosenEmployee, ChosenTeam } from '@/features/notifications/announcementView';
import type { Briefing, BriefingAudienceType, BriefingRequest } from './api';

/*
 * What the briefing form edits and sends, and how a briefing's text is shown. The text is plain: paragraphs
 * separated by a blank line, list lines starting with "- ". It is shown as text, never as HTML.
 */

export const LIMITS = {
  title: 160,
  content: 20000,
  contactName: 120,
  contactPhone: 40,
  question: 300,
  option: 200,
  questions: 5,
  options: { min: 2, max: 4 },
  repeatMonths: { min: 1, max: 36 },
} as const;

export const DEFAULT_REPEAT_MONTHS = 12;

export type ContentBlock = { kind: 'paragraph'; text: string } | { kind: 'list'; items: string[] };

/** The text as employees see it: paragraphs, and "- " lines grouped into lists. */
export function contentBlocks(content: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  for (const chunk of content.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    let lines: string[] = [];
    let items: string[] = [];
    const flushLines = () => {
      if (lines.length > 0) blocks.push({ kind: 'paragraph', text: lines.join('\n') });
      lines = [];
    };
    const flushItems = () => {
      if (items.length > 0) blocks.push({ kind: 'list', items });
      items = [];
    };
    for (const raw of chunk.split('\n')) {
      const line = raw.trimEnd();
      if (!line.trim()) continue;
      const item = /^\s*-\s+(.*)$/.exec(line);
      if (item) {
        flushLines();
        items.push(item[1] ?? '');
      } else {
        flushItems();
        lines.push(line.trim());
      }
    }
    flushLines();
    flushItems();
  }
  return blocks;
}

export type ContactKind = 'EMPLOYEE' | 'NAME';

export interface QuestionValues {
  text: string;
  options: { text: string }[];
  /** Index of the correct option. */
  correct: number;
}

export interface BriefingValues {
  title: string;
  content: string;
  contactKind: ContactKind;
  contactEmployee?: { id: string; name: string; employeeNumber?: string };
  contactName: string;
  contactPhone: string;
  audience: BriefingAudienceType;
  teams: ChosenTeam[];
  employees: ChosenEmployee[];
  dueOn?: string;
  repeat: boolean;
  /** Text of the number field, so it can be empty while typing. */
  repeatMonths: string;
  questions: QuestionValues[];
  attachment?: { documentId: string; fileName: string; sizeBytes: number };
}

export function emptyQuestion(): QuestionValues {
  return { text: '', options: [{ text: '' }, { text: '' }], correct: 0 };
}

export function briefingDefaults(): BriefingValues {
  return {
    title: '',
    content: '',
    contactKind: 'EMPLOYEE',
    contactName: '',
    contactPhone: '',
    audience: 'ALL',
    teams: [],
    employees: [],
    repeat: false,
    repeatMonths: String(DEFAULT_REPEAT_MONTHS),
    questions: [],
  };
}

/** The form filled from a stored draft. */
export function briefingValues(briefing: Briefing): BriefingValues {
  const contact = briefing.contactPerson;
  return {
    title: briefing.title,
    content: briefing.content,
    contactKind: contact.employee ? 'EMPLOYEE' : 'NAME',
    contactEmployee: contact.employee
      ? {
          id: contact.employee.id,
          name: contact.employee.displayName,
          employeeNumber: contact.employee.employeeNumber,
        }
      : undefined,
    contactName: contact.employee ? '' : (contact.name ?? ''),
    contactPhone: contact.phone ?? '',
    audience: briefing.audience.type,
    teams: (briefing.audience.teams ?? []).map((team) => ({ id: team.id, name: team.name })),
    employees: (briefing.audience.employees ?? []).map((employee) => ({
      id: employee.id,
      name: employee.displayName,
      employeeNumber: employee.employeeNumber,
    })),
    dueOn: briefing.dueOn,
    repeat: briefing.repeatEveryMonths !== undefined,
    repeatMonths: String(briefing.repeatEveryMonths ?? DEFAULT_REPEAT_MONTHS),
    questions: briefing.questions.map((question) => ({
      text: question.text,
      options: question.options.map((option) => ({ text: option.text })),
      correct: Math.max(
        0,
        question.options.findIndex((option) => option.id === question.correctOptionId),
      ),
    })),
    attachment: briefing.attachment,
  };
}

/** The request for the form's values: only the parts the chosen options use, empty text left out. */
export function briefingBody(values: BriefingValues, version?: number): BriefingRequest {
  const phone = values.contactPhone.trim();
  const contactPerson =
    values.contactKind === 'EMPLOYEE'
      ? {
          ...(values.contactEmployee ? { employeeId: values.contactEmployee.id } : {}),
          ...(phone ? { phone } : {}),
        }
      : { name: values.contactName.trim(), ...(phone ? { phone } : {}) };
  const audience =
    values.audience === 'TEAMS'
      ? { type: 'TEAMS' as const, teamIds: values.teams.map((team) => team.id) }
      : values.audience === 'EMPLOYEES'
        ? { type: 'EMPLOYEES' as const, employeeIds: values.employees.map((employee) => employee.id) }
        : { type: 'ALL' as const };
  return {
    title: values.title.trim(),
    content: values.content.trim(),
    contactPerson,
    audience,
    dueOn: values.dueOn ?? '',
    ...(values.repeat ? { repeatEveryMonths: Number(values.repeatMonths.trim()) } : {}),
    questions: values.questions.map((question) => ({
      text: question.text.trim(),
      options: question.options.map((option) => ({ text: option.text.trim() })),
      correctOptionIndex: question.correct,
    })),
    ...(values.attachment ? { attachmentDocumentId: values.attachment.documentId } : {}),
    ...(version !== undefined ? { version } : {}),
  };
}

/** A whole number within the limits, written without anything else. */
export function isWholeNumber(text: string, min: number, max: number): boolean {
  if (!/^\d+$/.test(text.trim())) return false;
  const value = Number(text.trim());
  return value >= min && value <= max;
}

/** "41 of 48 confirmed" as a ratio for the progress bar; 0 without recipients. */
export function confirmedRatio(confirmed: number, recipients: number): number {
  return recipients > 0 ? Math.min(1, confirmed / recipients) : 0;
}
