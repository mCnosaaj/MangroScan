import assert from "node:assert/strict";
import { createServer } from "vite";

const vite = await createServer({
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
  root: process.cwd(),
  server: { middlewareMode: true },
});

try {
  const {
    MISSION_NAME_MAX,
    MISSION_VALIDATION_MESSAGES,
    findDuplicateMission,
    parseCoordinateInput,
    parseSurveyDateTime,
    validateMissionDetailsStep,
    validateSurveyName,
  } = await vite.ssrLoadModule("/src/utils/missionValidation.ts");

  const refNow = new Date(2026, 11, 2, 9, 0, 0); // 2026-12-02 09:00 local

  // SM-002: Required Fields
  const blankResult = validateMissionDetailsStep({
    siteId: "",
    mission_code: "   ",
    title: "",
    objective: "   ",
    planned_start: "",
    planned_end: "",
    latitude: "",
    longitude: "",
    referenceNow: refNow,
  });
  assert.equal(blankResult.siteId, MISSION_VALIDATION_MESSAGES.required);
  assert.equal(blankResult.mission_code, MISSION_VALIDATION_MESSAGES.required);
  assert.equal(blankResult.title, MISSION_VALIDATION_MESSAGES.required);
  assert.equal(blankResult.objective, MISSION_VALIDATION_MESSAGES.required);
  assert.equal(blankResult.planned_start, MISSION_VALIDATION_MESSAGES.required);
  assert.equal(blankResult.planned_end, MISSION_VALIDATION_MESSAGES.required);

  // SM-002a: Latitude Bounds
  assert.equal(parseCoordinateInput("-90.0001", "lat").error, "Invalid GPS coordinates.");
  assert.equal(parseCoordinateInput("90.0001", "lat").error, "Invalid GPS coordinates.");
  assert.equal(parseCoordinateInput("-90", "lat").valid, true);
  assert.equal(parseCoordinateInput("90", "lat").valid, true);

  // SM-002b: Longitude Bounds
  assert.equal(parseCoordinateInput("-180.0001", "lng").error, "Invalid GPS coordinates.");
  assert.equal(parseCoordinateInput("180.0001", "lng").error, "Invalid GPS coordinates.");
  assert.equal(parseCoordinateInput("-180", "lng").valid, true);
  assert.equal(parseCoordinateInput("180", "lng").valid, true);

  // SM-002c: Date and Time Format
  for (const badDate of ["31/02/2026", "2026-13-01", "2026-10-30 25:61", "abc", "2026-02-29 09:00"]) {
    const parsed = parseSurveyDateTime(badDate, { referenceNow: refNow });
    assert.equal(parsed.valid, false, `Expected '${badDate}' to fail`);
    assert.equal(parsed.error, "Invalid date or time.");
  }
  const goodDate = parseSurveyDateTime("2026-12-15 08:30", { referenceNow: refNow });
  assert.equal(goodDate.valid, true);
  assert.equal(goodDate.isoLocal, "2026-12-15T08:30");

  // SM-002d: Past Survey Date (not permitted rule)
  const pastDate = parseSurveyDateTime("2026-12-01 08:00", { referenceNow: refNow });
  assert.equal(pastDate.valid, false);
  assert.equal(pastDate.error, "Survey date cannot be in the past.");
  const todayDate = parseSurveyDateTime("2026-12-02 10:00", { referenceNow: refNow });
  assert.equal(todayDate.valid, true);

  // SM-002e: Missing or Non-numeric Coordinates
  for (const badCoord of ["", "   ", "abc", "9.1.2", "9,1", "NaN"]) {
    const latRes = parseCoordinateInput(badCoord, "lat");
    assert.equal(latRes.valid, false);
    assert.equal(latRes.error, "Latitude must be a number.");
    const lngRes = parseCoordinateInput(badCoord, "lng");
    assert.equal(lngRes.valid, false);
    assert.equal(lngRes.error, "Longitude must be a number.");
  }

  // SM-002f: Unusual Characters and Length
  assert.equal(validateSurveyName("<script>alert(1)</script>"), undefined);
  assert.equal(validateSurveyName("Bakhawan — Ñandú Écologique 日本語"), undefined);
  assert.equal(validateSurveyName("A".repeat(MISSION_NAME_MAX)), undefined);
  assert.equal(validateSurveyName("A".repeat(MISSION_NAME_MAX + 1)), "Survey name is too long.");

  // SM-004: Duplicate Creation (reject_duplicate rule)
  const existing = [
    {
      mission_id: "00000000-0000-0000-0000-000000000001",
      site_id: "site-1",
      mission_title: "Bakhawan Canopy Survey",
      planned_start_at: "2026-12-20T08:00:00",
    },
  ];
  assert.ok(findDuplicateMission({
    siteId: "site-1",
    title: "  bakhawan canopy survey ",
    plannedStart: "2026-12-20 14:00",
  }, existing));
  assert.equal(findDuplicateMission({
    siteId: "site-2",
    title: "Bakhawan Canopy Survey",
    plannedStart: "2026-12-20 08:00",
  }, existing), undefined);

  const dupStepErrors = validateMissionDetailsStep({
    siteId: "site-1",
    mission_code: "MSN-200",
    title: "Bakhawan Canopy Survey",
    objective: "Repeat survey check",
    planned_start: "2026-12-20 08:00",
    planned_end: "2026-12-20 11:00",
    latitude: "11.7100",
    longitude: "122.3600",
    existingMissions: existing,
    referenceNow: refNow,
  });
  assert.equal(dupStepErrors.duplicate, "A mission with the same name, date, and location already exists.");

  console.log("All SM-002..SM-004 black-box validation unit assertions passed.");
} finally {
  await vite.close();
}
