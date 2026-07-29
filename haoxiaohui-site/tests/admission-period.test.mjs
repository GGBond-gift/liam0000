import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ADMISSION_QUESTION_SET_VERSION,
  ADMISSION_RULE_VERSION,
  getBeijingQuarterPeriod,
} from "../app/admission-period.mjs";

test("admission version constants are stable", () => {
  assert.equal(ADMISSION_RULE_VERSION, "admission-v1");
  assert.equal(ADMISSION_QUESTION_SET_VERSION, "admission-questions-v1");
});

test("quarter period uses Beijing time at Q2 to Q3 boundary", () => {
  assert.equal(getBeijingQuarterPeriod(Date.parse("2026-06-30T15:59:59.999Z")).periodKey, "2026Q2");
  assert.equal(getBeijingQuarterPeriod(Date.parse("2026-06-30T16:00:00.000Z")).periodKey, "2026Q3");
});

test("quarter period uses Beijing time at Q3 to Q4 boundary", () => {
  assert.equal(getBeijingQuarterPeriod(Date.parse("2026-09-30T15:59:59.999Z")).periodKey, "2026Q3");
  assert.equal(getBeijingQuarterPeriod(Date.parse("2026-09-30T16:00:00.000Z")).periodKey, "2026Q4");
});

test("quarter helper returns concrete UTC boundaries for the current period", () => {
  const period = getBeijingQuarterPeriod(Date.parse("2026-07-28T09:00:00.000Z"));

  assert.deepEqual(period, {
    periodKey: "2026Q3",
    startsAt: Date.parse("2026-06-30T16:00:00.000Z"),
    endsAt: Date.parse("2026-09-30T15:59:59.999Z"),
  });
});
