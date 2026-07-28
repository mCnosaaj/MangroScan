-- LEGACY ONLY. Superseded by the enterprise clean baseline.
-- Capstone hardening migration for existing MangroScan Supabase projects.
-- Run after the current schema/security SQL files have already been applied.

begin;

alter table if exists public.processing_jobs
  add column if not exists candidate_summary jsonb not null default '[]'::jsonb;

alter table if exists public.tree_observations
  add column if not exists latitude numeric,
  add column if not exists longitude numeric;

alter table if exists public.captured_assets
  add column if not exists latitude numeric,
  add column if not exists longitude numeric;

commit;
