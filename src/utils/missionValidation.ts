export const MISSION_NAME_MAX = 150;
export const MISSION_CODE_MAX = 50;

/**
 * Rule for SM-002d: Past survey dates are NOT permitted on new mission creation.
 */
export const ALLOW_PAST_SURVEY_DATES = false;

/**
 * Rule for SM-004: Reject duplicate missions matching the same normalized name,
 * survey calendar date, and site/location.
 */
export const DUP_MISSION_RULE = "reject_duplicate" as const;

export const MISSION_VALIDATION_MESSAGES = {
  required: "This field is required.",
  invalidGps: "Invalid GPS coordinates.",
  latNotNumber: "Latitude must be a number.",
  lngNotNumber: "Longitude must be a number.",
  invalidDateTime: "Invalid date or time.",
  pastSurveyDate: "Survey date cannot be in the past.",
  endBeforeStart: "Planned end must be after planned start.",
  nameTooLong: "Survey name is too long.",
  codeTooLong: `Mission code must be ${MISSION_CODE_MAX} characters or fewer.`,
  duplicateMission: "A mission with the same name, date, and location already exists.",
} as const;

const STRICT_NUMBER_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

export interface CoordinateParseResult {
  valid: boolean;
  value?: number;
  error?: string;
}

/**
 * Validates and parses latitude or longitude strings per SM-002a, SM-002b, SM-002e.
 */
export function parseCoordinateInput(raw: string, axis: "lat" | "lng"): CoordinateParseResult {
  const trimmed = raw.trim();
  const nonNumericMessage = axis === "lat"
    ? MISSION_VALIDATION_MESSAGES.latNotNumber
    : MISSION_VALIDATION_MESSAGES.lngNotNumber;

  if (!trimmed || !STRICT_NUMBER_RE.test(trimmed)) {
    return { valid: false, error: nonNumericMessage };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { valid: false, error: nonNumericMessage };
  }

  const min = axis === "lat" ? -90 : -180;
  const max = axis === "lat" ? 90 : 180;
  if (parsed < min || parsed > max) {
    return { valid: false, error: MISSION_VALIDATION_MESSAGES.invalidGps };
  }

  return { valid: true, value: parsed };
}

export interface SurveyDateParseResult {
  valid: boolean;
  date?: Date;
  isoLocal?: string;
  dateKey?: string;
  error?: string;
}

const ISO_DATE_TIME_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toDatetimeLocalInput(date: Date): string {
  return `${toLocalDateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function todayDatetimeMin(referenceNow: Date = new Date()): string {
  return `${toLocalDateKey(referenceNow)}T00:00`;
}

export function endDatetimeMin(plannedStartRaw: string, referenceNow: Date = new Date()): string {
  const parsed = parseSurveyDateTime(plannedStartRaw, { rejectPast: false, referenceNow });
  if (parsed.valid && parsed.date) {
    const minEnd = new Date(parsed.date.getTime() + 60_000);
    return toDatetimeLocalInput(minEnd);
  }
  return todayDatetimeMin(referenceNow);
}

/**
 * Parses YYYY-MM-DD[T| ]HH:mm[:ss] or YYYY-MM-DD with strict calendar verification (SM-002c)
 * and optional past-date rejection (SM-002d).
 */
export function parseSurveyDateTime(
  raw: string,
  options: { rejectPast?: boolean; referenceNow?: Date } = {},
): SurveyDateParseResult {
  const { rejectPast = !ALLOW_PAST_SURVEY_DATES, referenceNow = new Date() } = options;
  const trimmed = raw.trim();

  if (!trimmed) {
    return { valid: false, error: MISSION_VALIDATION_MESSAGES.required };
  }

  const match = ISO_DATE_TIME_RE.exec(trimmed);
  if (!match) {
    return { valid: false, error: MISSION_VALIDATION_MESSAGES.invalidDateTime };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 8;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  const second = match[6] !== undefined ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return { valid: false, error: MISSION_VALIDATION_MESSAGES.invalidDateTime };
  }

  const constructed = new Date(year, month - 1, day, hour, minute, second, 0);
  if (
    Number.isNaN(constructed.getTime())
    || constructed.getFullYear() !== year
    || constructed.getMonth() !== month - 1
    || constructed.getDate() !== day
    || constructed.getHours() !== hour
    || constructed.getMinutes() !== minute
    || constructed.getSeconds() !== second
  ) {
    return { valid: false, error: MISSION_VALIDATION_MESSAGES.invalidDateTime };
  }

  const dateKey = `${pad2(year)}-${pad2(month)}-${pad2(day)}`;
  if (rejectPast) {
    const startOfToday = new Date(
      referenceNow.getFullYear(),
      referenceNow.getMonth(),
      referenceNow.getDate(),
      0,
      0,
      0,
      0,
    );
    const surveyDay = new Date(year, month - 1, day, 0, 0, 0, 0);
    if (surveyDay.getTime() < startOfToday.getTime()) {
      return { valid: false, error: MISSION_VALIDATION_MESSAGES.pastSurveyDate };
    }
  }

  return {
    valid: true,
    date: constructed,
    isoLocal: `${dateKey}T${pad2(hour)}:${pad2(minute)}`,
    dateKey,
  };
}

/**
 * Validates survey name without stripping Unicode or special text (SM-002, SM-002f).
 */
export function validateSurveyName(raw: string, maxLength = MISSION_NAME_MAX): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return MISSION_VALIDATION_MESSAGES.required;
  }
  if (raw.length > maxLength || trimmed.length > maxLength) {
    return MISSION_VALIDATION_MESSAGES.nameTooLong;
  }
  return undefined;
}

export function validateMissionCode(raw: string, maxLength = MISSION_CODE_MAX): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return MISSION_VALIDATION_MESSAGES.required;
  }
  if (trimmed.length > maxLength) {
    return MISSION_VALIDATION_MESSAGES.codeTooLong;
  }
  return undefined;
}

export interface DuplicateCandidate {
  mission_id?: string;
  site_id: string;
  mission_title: string;
  planned_start_at?: string | null;
}

function extractDateKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsedDirect = parseSurveyDateTime(value, { rejectPast: false });
  if (parsedDirect.valid && parsedDirect.dateKey) {
    return parsedDirect.dateKey;
  }
  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) return null;
  return toLocalDateKey(parsedDate);
}

/**
 * Checks DUP_MISSION_RULE (SM-004): matches trimmed lowercase mission name,
 * survey calendar date (YYYY-MM-DD), and site_id.
 */
export function findDuplicateMission(
  candidate: { siteId: string; title: string; plannedStart: string },
  existingMissions: readonly DuplicateCandidate[],
): DuplicateCandidate | undefined {
  const normalizedTitle = candidate.title.trim().toLowerCase();
  const candidateDate = extractDateKey(candidate.plannedStart);
  if (!candidate.siteId || !normalizedTitle || !candidateDate) {
    return undefined;
  }

  return existingMissions.find((existing) => {
    if (existing.site_id !== candidate.siteId) return false;
    if (existing.mission_title.trim().toLowerCase() !== normalizedTitle) return false;
    const existingDate = extractDateKey(existing.planned_start_at);
    return existingDate === candidateDate;
  });
}

export interface MissionDetailsFieldErrors {
  siteId?: string;
  mission_code?: string;
  title?: string;
  objective?: string;
  planned_start?: string;
  planned_end?: string;
  latitude?: string;
  longitude?: string;
  coverage_target_ha?: string;
  duplicate?: string;
}

export function validateMissionDetailsStep(input: {
  siteId: string;
  mission_code: string;
  title: string;
  objective: string;
  planned_start: string;
  planned_end: string;
  badDateStart?: boolean;
  badDateEnd?: boolean;
  latitude: string;
  longitude: string;
  coverage_target_ha?: string;
  existingMissions?: readonly DuplicateCandidate[];
  referenceNow?: Date;
}): MissionDetailsFieldErrors {
  const errors: MissionDetailsFieldErrors = {};

  if (!input.siteId.trim()) {
    errors.siteId = MISSION_VALIDATION_MESSAGES.required;
  }

  const codeError = validateMissionCode(input.mission_code);
  if (codeError) errors.mission_code = codeError;

  const titleError = validateSurveyName(input.title);
  if (titleError) errors.title = titleError;

  if (!input.objective.trim()) {
    errors.objective = MISSION_VALIDATION_MESSAGES.required;
  }

  const startResult = input.badDateStart
    ? { valid: false, error: MISSION_VALIDATION_MESSAGES.invalidDateTime }
    : parseSurveyDateTime(input.planned_start, {
        rejectPast: !ALLOW_PAST_SURVEY_DATES,
        referenceNow: input.referenceNow,
      });
  if (!startResult.valid) {
    errors.planned_start = startResult.error;
  }

  const endResult = input.badDateEnd
    ? { valid: false, error: MISSION_VALIDATION_MESSAGES.invalidDateTime }
    : parseSurveyDateTime(input.planned_end, {
        rejectPast: !ALLOW_PAST_SURVEY_DATES,
        referenceNow: input.referenceNow,
      });
  if (!endResult.valid) {
    errors.planned_end = endResult.error;
  } else if (startResult.valid && startResult.date && endResult.date && endResult.date.getTime() <= startResult.date.getTime()) {
    errors.planned_end = MISSION_VALIDATION_MESSAGES.endBeforeStart;
  }

  const latResult = parseCoordinateInput(input.latitude, "lat");
  if (!latResult.valid) errors.latitude = latResult.error;

  const lngResult = parseCoordinateInput(input.longitude, "lng");
  if (!lngResult.valid) errors.longitude = lngResult.error;

  if (input.coverage_target_ha?.trim()) {
    const num = Number(input.coverage_target_ha);
    if (!Number.isFinite(num) || num <= 0) {
      errors.coverage_target_ha = "Target coverage must be a positive number.";
    }
  }

  if (!errors.title && !errors.planned_start && input.existingMissions?.length) {
    const duplicate = findDuplicateMission(
      { siteId: input.siteId, title: input.title, plannedStart: input.planned_start },
      input.existingMissions,
    );
    if (duplicate) {
      errors.duplicate = MISSION_VALIDATION_MESSAGES.duplicateMission;
    }
  }

  return errors;
}
