export const ADMISSION_RULE_VERSION = "admission-v1";
export const ADMISSION_QUESTION_SET_VERSION = "admission-questions-v1";

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

export function getBeijingQuarterPeriod(nowMs = Date.now()) {
  const beijingDate = new Date(nowMs + BEIJING_OFFSET_MS);
  const year = beijingDate.getUTCFullYear();
  const month = beijingDate.getUTCMonth();
  const quarterIndex = Math.floor(month / 3);
  const startsAt = Date.UTC(year, quarterIndex * 3, 1) - BEIJING_OFFSET_MS;
  const endsAt = Date.UTC(year, quarterIndex * 3 + 3, 1) - BEIJING_OFFSET_MS - 1;

  return {
    periodKey: `${year}Q${quarterIndex + 1}`,
    startsAt,
    endsAt,
  };
}
