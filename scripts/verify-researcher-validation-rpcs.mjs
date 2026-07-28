import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  return match ? [[match[1], match[2].replace(/^["']|["']$/g, "")]] : [];
}));
const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error("Missing hosted Supabase client configuration.");

const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const password = "MangroScan-Dev-2026!";
const stamp = Date.now().toString(36).toUpperCase();
const startedAt = new Date().toISOString();
const evidence = {};
let sessionId;
const flagIds = [];

async function signIn(email) {
  const result = await client.auth.signInWithPassword({ email, password });
  if (result.error) throw result.error;
}
async function rpc(name, args = {}) {
  const result = await client.rpc(name, args);
  if (result.error) throw new Error(`${name}: ${result.error.message}`);
  return result.data;
}
async function cleanup() {
  await client.auth.signOut();
  await signIn("seed.researcher@example.test");
  if (sessionId) {
    const removed = await client.from("validation_sessions").delete().eq("validation_session_id", sessionId);
    if (removed.error) throw removed.error;
  }
  if (flagIds.length) {
    const removed = await client.from("confidence_review_flags").delete().in("flag_id", flagIds);
    if (removed.error) throw removed.error;
  }
  await client.auth.signOut();
}

try {
  await signIn("seed.researcher@example.test");
  const scopes = await rpc("get_researcher_validation_scopes");
  const mission = scopes.missions.find((item) => item.mission_code === "MISSION-SIIT-BASELINE-001")
    ?? scopes.missions[0];
  if (!mission) throw new Error("No Researcher-visible mission is available.");

  const countSummary = await client.from("tree_count_summaries")
    .select("tree_count_summary_id")
    .eq("mission_id", mission.mission_id)
    .neq("tree_count_summary_id", "65500000-0000-4000-8000-000000000001")
    .order("tree_count_summary_id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (countSummary.error) throw countSummary.error;
  if (!countSummary.data) throw new Error("The seeded mission has no tree-count summary.");
  const countFlag = await rpc("upsert_confidence_review_flag", {
    p_payload: {
      mission_id: mission.mission_id,
      source_result_id: countSummary.data.tree_count_summary_id,
      result_type: "count",
      status: "open",
      review_note: `Explicit tree-count review ${stamp}`,
    },
  });
  flagIds.push(countFlag.flag_id);

  const queue = await rpc("get_confidence_review_queue", {
    p_mission_id: mission.mission_id,
    p_page: 1,
    p_page_size: 100,
  });
  const countQueue = await rpc("get_confidence_review_queue", {
    p_mission_id: mission.mission_id,
    p_result_type: "count",
    p_page: 1,
    p_page_size: 10,
  });
  const treeCandidates = queue.records.filter((item) => item.tree_observation_id && !item.flag_id);
  if (treeCandidates.length < 3) throw new Error("Confidence queue needs at least three tree observations for full decision verification.");
  const resultTypes = new Set([...queue.records, ...countQueue.records].map((item) => item.result_type));
  for (const required of ["detection", "species", "height", "age", "count"]) {
    if (!resultTypes.has(required)) throw new Error(`Confidence queue is missing ${required}.`);
  }

  const [first, second, third] = treeCandidates;
  const treeIds = [first.tree_observation_id, second.tree_observation_id, third.tree_observation_id];
  const originalTrees = await client.from("tree_observations")
    .select("tree_observation_id,tree_location,crown_polygon,bounding_box,detection_confidence,predicted_species_id,accepted_species_id,final_height_m,final_estimated_age_years,validation_status,updated_at")
    .in("tree_observation_id", treeIds);
  if (originalTrees.error) throw originalTrees.error;
  const originalSpecies = await client.from("species_classification_results")
    .select("*").in("tree_observation_id", treeIds).order("classification_result_id");
  const originalHeights = await client.from("canopy_height_estimations")
    .select("*").in("tree_observation_id", treeIds).order("height_estimation_id");
  const originalAges = await client.from("age_estimations")
    .select("*").in("tree_observation_id", treeIds).order("age_estimation_id");
  if (originalSpecies.error || originalHeights.error || originalAges.error) {
    throw originalSpecies.error ?? originalHeights.error ?? originalAges.error;
  }
  const originals = JSON.stringify({
    trees: originalTrees.data,
    species: originalSpecies.data,
    heights: originalHeights.data,
    ages: originalAges.data,
  });

  const assignee = scopes.assignees.find((item) => item.role_code === "environmental_specialist")
    ?? scopes.assignees.find((item) => item.role_code === "researcher");
  if (!assignee) throw new Error("No eligible validation assignee is available.");

  const flagged = await rpc("upsert_confidence_review_flag", {
    p_payload: {
      mission_id: mission.mission_id,
      tree_observation_id: first.tree_observation_id,
      source_result_id: first.result_id,
      result_type: first.result_type,
      status: "assigned",
      review_note: `RPC verification ${stamp}`,
      assigned_to: assignee.user_id,
    },
  });
  flagIds.push(flagged.flag_id);

  const createdSession = await rpc("create_researcher_validation_session", {
    p_payload: {
      mission_id: mission.mission_id,
      flight_session_id: first.flight_session_id,
      plot_id: mission.plots[0]?.plot_id,
      session_name: `Validation RPC ${stamp}`,
      validation_method: "targeted_low_confidence_review",
      assigned_to: assignee.user_id,
      validation_date: new Date().toISOString().slice(0, 10),
      notes: "Ephemeral complete ground-truth workflow verification.",
      flag_id: flagged.flag_id,
    },
  });
  sessionId = createdSession.validation_session_id;

  const speciesId = scopes.species[0]?.species_id;
  if (!speciesId) throw new Error("No species reference is available.");
  const gt1 = await rpc("create_researcher_ground_truth_record", {
    p_payload: {
      validation_session_id: sessionId,
      field_code: `GT-${stamp}-01`,
      species_id: speciesId,
      longitude: Number(first.location.coordinates[0]) + 0.000002,
      latitude: Number(first.location.coordinates[1]) + 0.000002,
      height_m: 8.42,
      estimated_age_years: 11.5,
      diameter_cm: 18.2,
      crown_diameter_m: 4.1,
      health_status: "healthy",
      is_tree: true,
      photo_path: `validation-photos/${stamp}-01.jpg`,
      notes: "Matched field record.",
      age_notes: "Reference age approximated from field indicators.",
      recorded_at: new Date().toISOString(),
    },
  });
  const gt2 = await rpc("create_researcher_ground_truth_record", {
    p_payload: {
      validation_session_id: sessionId,
      field_code: `GT-${stamp}-02`,
      species_id: speciesId,
      longitude: Number(second.location.coordinates[0]) + 0.000003,
      latitude: Number(second.location.coordinates[1]) + 0.000003,
      height_m: 9.15,
      estimated_age_years: 13.2,
      diameter_cm: 21.4,
      health_status: "stressed",
      is_tree: true,
      notes: "Correction field record.",
      recorded_at: new Date().toISOString(),
    },
  });
  const gt3 = await rpc("create_researcher_ground_truth_record", {
    p_payload: {
      validation_session_id: sessionId,
      field_code: `GT-${stamp}-03`,
      species_id: speciesId,
      longitude: Number(third.location.coordinates[0]) + 0.00008,
      latitude: Number(third.location.coordinates[1]) + 0.00008,
      height_m: 6.75,
      estimated_age_years: 8.4,
      diameter_cm: 15.6,
      health_status: "healthy",
      is_tree: true,
      notes: "Field tree missed by AI.",
      recorded_at: new Date().toISOString(),
    },
  });

  const matched = await rpc("save_researcher_validation_decision", {
    p_payload: {
      validation_session_id: sessionId,
      ground_truth_id: gt1.ground_truth_id,
      tree_observation_id: first.tree_observation_id,
      decision: "matched",
      accepted_species_id: speciesId,
      accepted_height_m: 8.42,
      accepted_age_years: 11.5,
      accepted_is_tree: true,
      notes: "Confirmed mission AI-to-field match.",
      validation_evidence: { source: "rpc_verification" },
    },
  });
  await rpc("compute_validation_match_errors", { p_validation_match_id: matched.validation_match_id });
  const corrected = await rpc("save_researcher_validation_decision", {
    p_payload: {
      validation_session_id: sessionId,
      ground_truth_id: gt2.ground_truth_id,
      tree_observation_id: second.tree_observation_id,
      decision: "corrected",
      accepted_species_id: speciesId,
      accepted_height_m: 9.15,
      accepted_age_years: 13.2,
      accepted_is_tree: true,
      corrected_geometry: {
        type: "Point",
        coordinates: [Number(second.location.coordinates[0]) + 0.000003, Number(second.location.coordinates[1]) + 0.000003],
      },
      notes: "Accepted correction stored separately from AI evidence.",
      validation_evidence: { source: "rpc_verification", correction_reason: "field_measurement" },
    },
  });
  const falsePositive = await rpc("save_researcher_validation_decision", {
    p_payload: {
      validation_session_id: sessionId,
      tree_observation_id: third.tree_observation_id,
      decision: "false_positive",
      accepted_is_tree: false,
      notes: "AI detection did not correspond to a field tree.",
      validation_evidence: { source: "rpc_verification" },
    },
  });
  const falseNegative = await rpc("save_researcher_validation_decision", {
    p_payload: {
      validation_session_id: sessionId,
      ground_truth_id: gt3.ground_truth_id,
      decision: "false_negative",
      accepted_species_id: speciesId,
      accepted_height_m: 6.75,
      accepted_age_years: 8.4,
      accepted_is_tree: true,
      notes: "Field tree was absent from AI detections.",
      validation_evidence: { source: "rpc_verification" },
    },
  });

  const metrics = await rpc("recompute_validation_accuracy", { p_validation_session_id: sessionId });
  const metricCodes = new Set(metrics.map((item) => item.metric_code));
  for (const required of ["detection_precision", "detection_recall", "detection_f1", "species_accuracy", "height_rmse", "height_mae", "age_mae", "mean_spatial_error"]) {
    if (!metricCodes.has(required)) throw new Error(`Accuracy metrics are missing ${required}.`);
  }

  const workspace = await rpc("get_validation_workspace", { p_validation_session_id: sessionId });
  const decisions = new Set(workspace.matches.map((item) => item.decision));
  for (const required of ["matched", "corrected", "false_positive", "false_negative"]) {
    if (!decisions.has(required)) throw new Error(`Workspace is missing ${required}.`);
  }
  if (workspace.ground_truth_records.length !== 3 || workspace.matches.length !== 4 || workspace.metrics.length !== 8) {
    throw new Error("Validation workspace did not preserve the complete workflow after refresh.");
  }
  if (!workspace.matches.every((item) => item.decision === "false_negative" || Object.keys(item.original_prediction ?? {}).length > 0)) {
    throw new Error("An AI-linked match does not preserve its original prediction snapshot.");
  }
  const expectedLayers = ["site_boundary", "plot", "ai_observations", "ground_truth", "match_lines", "false_positives", "false_negatives", "corrections"];
  for (const layer of expectedLayers) {
    if (workspace.layers[layer]?.type !== "FeatureCollection") throw new Error(`Invalid validation layer ${layer}.`);
  }

  const finalTrees = await client.from("tree_observations")
    .select("tree_observation_id,tree_location,crown_polygon,bounding_box,detection_confidence,predicted_species_id,accepted_species_id,final_height_m,final_estimated_age_years,validation_status,updated_at")
    .in("tree_observation_id", treeIds);
  const finalSpecies = await client.from("species_classification_results").select("*").in("tree_observation_id", treeIds).order("classification_result_id");
  const finalHeights = await client.from("canopy_height_estimations").select("*").in("tree_observation_id", treeIds).order("height_estimation_id");
  const finalAges = await client.from("age_estimations").select("*").in("tree_observation_id", treeIds).order("age_estimation_id");
  if (finalTrees.error || finalSpecies.error || finalHeights.error || finalAges.error) {
    throw finalTrees.error ?? finalSpecies.error ?? finalHeights.error ?? finalAges.error;
  }
  const finals = JSON.stringify({
    trees: finalTrees.data,
    species: finalSpecies.data,
    heights: finalHeights.data,
    ages: finalAges.data,
  });
  if (originals !== finals) throw new Error("Original AI rows changed during validation.");

  evidence.queue = {
    total: queue.total_count,
    result_types: [...resultTypes].sort(),
    grouped: queue.groups.length,
  };
  evidence.created = {
    session_id: sessionId,
    ground_truth_records: workspace.ground_truth_records.length,
    matches: workspace.matches.length,
    decisions: [...decisions].sort(),
    metrics: workspace.metrics.length,
  };
  evidence.errors = {
    spatial_m: matched.distance_error_m,
    corrected_match: corrected.validation_match_id,
    false_positive: falsePositive.validation_match_id,
    false_negative: falseNegative.validation_match_id,
  };
  evidence.original_predictions_unchanged = true;
  evidence.refresh_persistence = true;
  await client.auth.signOut();

  await signIn("seed.admin@example.test");
  const audit = await client.from("audit_logs")
    .select("table_name,action,record_id")
    .in("table_name", ["confidence_review_flags", "validation_sessions", "ground_truth_tree_records", "validation_matches", "accuracy_metrics"])
    .gte("occurred_at", startedAt);
  if (audit.error) throw audit.error;
  const audited = new Set((audit.data ?? []).map((item) => item.table_name));
  for (const table of ["confidence_review_flags", "validation_sessions", "ground_truth_tree_records", "validation_matches", "accuracy_metrics"]) {
    if (!audited.has(table)) throw new Error(`Missing audit rows for ${table}.`);
  }
  evidence.audit_tables = [...audited].sort();
  await client.auth.signOut();

  await signIn("seed.operator@example.test");
  const operatorQueue = await client.rpc("get_confidence_review_queue", { p_mission_id: mission.mission_id });
  if (!operatorQueue.error) throw new Error("Drone Operator unexpectedly accessed the confidence queue.");
  const operatorSession = await client.rpc("create_researcher_validation_session", {
    p_payload: { mission_id: mission.mission_id, session_name: "Denied" },
  });
  if (!operatorSession.error) throw new Error("Drone Operator unexpectedly created a validation session.");
  evidence.operator_forbidden = true;
  await client.auth.signOut();

  const anonymousQueue = await client.rpc("get_confidence_review_queue", { p_mission_id: mission.mission_id });
  if (!anonymousQueue.error) throw new Error("Anonymous session unexpectedly accessed the confidence queue.");
  evidence.anonymous_forbidden = true;
} finally {
  if (sessionId || flagIds.length) {
    try {
      await cleanup();
      evidence.cleanup = true;
    } catch (cleanupError) {
      evidence.cleanup = cleanupError instanceof Error ? cleanupError.message : "cleanup failed";
    }
  }
}

console.log(JSON.stringify({ status: "pass", evidence }, null, 2));
