-- Migration: 20260727002600_researcher_report_center.sql
-- Description: Expand reports table schema, RLS, and RPCs for Researcher Report Preparation Workflow

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS flight_ids jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sections jsonb DEFAULT '["tree_detection","species_classification","canopy_height","age_approximation","ground_truth_validation","accuracy_metrics"]'::jsonb,
  ADD COLUMN IF NOT EXISTS maps_charts jsonb DEFAULT '["spatial_overview","species_distribution","height_histogram"]'::jsonb,
  ADD COLUMN IF NOT EXISTS audience text DEFAULT 'Prepared for LGU/DENR review',
  ADD COLUMN IF NOT EXISTS interpretation text,
  ADD COLUMN IF NOT EXISTS limitations text,
  ADD COLUMN IF NOT EXISTS recommendations text,
  ADD COLUMN IF NOT EXISTS completeness_score numeric DEFAULT 100,
  ADD COLUMN IF NOT EXISTS completeness_details jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS formats jsonb DEFAULT '["PDF","CSV","XLSX","GeoJSON","KML"]'::jsonb;

-- Ensure RLS policies for reports and exported_files
DROP POLICY IF EXISTS reports_read ON public.reports;
CREATE POLICY reports_read ON public.reports FOR SELECT TO authenticated
  USING (
    organization_id = public.current_user_organization_id()
    AND (public.has_permission('reports.read') OR public.has_permission('exports.download'))
  );

DROP POLICY IF EXISTS reports_generate ON public.reports;
CREATE POLICY reports_generate ON public.reports FOR ALL TO authenticated
  USING (
    organization_id = public.current_user_organization_id()
    AND public.has_permission('reports.generate')
  )
  WITH CHECK (
    organization_id = public.current_user_organization_id()
    AND public.has_permission('reports.generate')
  );

-- Create stored procedure for calculating report data completeness
CREATE OR REPLACE FUNCTION public.check_report_completeness(
  p_site_id uuid,
  p_mission_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_site_boundary boolean := false;
  v_has_approved_flights boolean := false;
  v_has_processing_jobs boolean := false;
  v_has_trees boolean := false;
  v_has_species boolean := false;
  v_has_height boolean := false;
  v_has_age boolean := false;
  v_has_validations boolean := false;
  v_has_accuracy boolean := false;
  v_open_flags integer := 0;
  v_score numeric := 100;
  v_checks jsonb := '[]'::jsonb;
BEGIN
  IF p_site_id IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.site_boundaries WHERE site_id = p_site_id) INTO v_has_site_boundary;
  END IF;

  IF p_mission_id IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM public.flight_sessions WHERE mission_id = p_mission_id AND status IN ('completed','approved')) INTO v_has_approved_flights;
    SELECT EXISTS (SELECT 1 FROM public.processing_jobs WHERE mission_id = p_mission_id) INTO v_has_processing_jobs;
    SELECT EXISTS (SELECT 1 FROM public.tree_observations WHERE mission_id = p_mission_id) INTO v_has_trees;
    SELECT EXISTS (SELECT 1 FROM public.tree_observations WHERE mission_id = p_mission_id AND final_species IS NOT NULL) INTO v_has_species;
    SELECT EXISTS (SELECT 1 FROM public.tree_observations WHERE mission_id = p_mission_id AND final_height IS NOT NULL) INTO v_has_height;
    SELECT EXISTS (SELECT 1 FROM public.tree_observations WHERE mission_id = p_mission_id AND estimated_age IS NOT NULL) INTO v_has_age;
    SELECT EXISTS (SELECT 1 FROM public.validation_sessions WHERE mission_id = p_mission_id) INTO v_has_validations;
    SELECT EXISTS (
      SELECT 1 FROM public.accuracy_metrics am
      JOIN public.validation_sessions vs ON am.validation_session_id = vs.session_id
      WHERE vs.mission_id = p_mission_id
    ) INTO v_has_accuracy;
    SELECT count(*) FROM public.confidence_review_flags WHERE mission_id = p_mission_id AND status = 'open' INTO v_open_flags;
  END IF;

  -- Build check items
  IF NOT v_has_site_boundary THEN
    v_score := v_score - 15;
    v_checks := v_checks || jsonb_build_object('key', 'site_boundary', 'label', 'Site Boundary', 'passed', false, 'severity', 'warning', 'message', 'Survey site has no defined polygon boundary.');
  ELSE
    v_checks := v_checks || jsonb_build_object('key', 'site_boundary', 'label', 'Site Boundary', 'passed', true, 'severity', 'info', 'message', 'Geospatial survey site boundary polygon exists.');
  END IF;

  IF NOT v_has_approved_flights THEN
    v_score := v_score - 15;
    v_checks := v_checks || jsonb_build_object('key', 'approved_flights', 'label', 'Approved Flights', 'passed', false, 'severity', 'critical', 'message', 'Mission has no completed/approved flight sessions.');
  ELSE
    v_checks := v_checks || jsonb_build_object('key', 'approved_flights', 'label', 'Approved Flights', 'passed', true, 'severity', 'info', 'message', 'Flight session coverage verified.');
  END IF;

  IF NOT v_has_trees THEN
    v_score := v_score - 20;
    v_checks := v_checks || jsonb_build_object('key', 'tree_observations', 'label', 'Tree Detections', 'passed', false, 'severity', 'critical', 'message', 'No detected tree observations linked to mission.');
  ELSE
    v_checks := v_checks || jsonb_build_object('key', 'tree_observations', 'label', 'Tree Detections', 'passed', true, 'severity', 'info', 'message', 'AI tree crown detections present.');
  END IF;

  IF NOT v_has_validations THEN
    v_score := v_score - 15;
    v_checks := v_checks || jsonb_build_object('key', 'ground_truth_validation', 'label', 'Field Validation', 'passed', false, 'severity', 'warning', 'message', 'No ground-truth field validation session conducted for mission.');
  ELSE
    v_checks := v_checks || jsonb_build_object('key', 'ground_truth_validation', 'label', 'Field Validation', 'passed', true, 'severity', 'info', 'message', 'Field validation records linked.');
  END IF;

  IF v_open_flags > 0 THEN
    v_score := v_score - (v_open_flags * 5);
    v_checks := v_checks || jsonb_build_object('key', 'open_confidence_flags', 'label', 'Confidence Review', 'passed', false, 'severity', 'warning', 'message', format('%s low-confidence observation flag(s) remain open.', v_open_flags));
  ELSE
    v_checks := v_checks || jsonb_build_object('key', 'open_confidence_flags', 'label', 'Confidence Review', 'passed', true, 'severity', 'info', 'message', 'All low-confidence flags reviewed or resolved.');
  END IF;

  IF v_score < 0 THEN v_score := 0; END IF;

  RETURN jsonb_build_object(
    'score', v_score,
    'checks', v_checks,
    'has_site_boundary', v_has_site_boundary,
    'has_approved_flights', v_has_approved_flights,
    'has_trees', v_has_trees,
    'has_species', v_has_species,
    'has_height', v_has_height,
    'has_age', v_has_age,
    'has_validations', v_has_validations,
    'has_accuracy', v_has_accuracy,
    'open_flags', v_open_flags
  );
END;
$$;
