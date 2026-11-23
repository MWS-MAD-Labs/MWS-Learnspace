-- The team is read from Central and the IEP starts with the semester, so the section holds nothing.
-- Duration and frequency are numbers with a unit now; the words written before cannot be read as numbers, so they are cleared.
UPDATE "iep_programs"
SET "content" = jsonb_set(
  jsonb_set(
    jsonb_set("content", '{TEAM}', '{}'::jsonb),
    '{SERVICES,non_academic}',
    (("content"->'SERVICES'->'non_academic') - 'duration' - 'frequency') || '{"duration": null, "frequency": null}'::jsonb
  ),
  '{SCHEDULE,services}',
  COALESCE(
    (
      SELECT jsonb_agg((service - 'duration' - 'frequency') || '{"duration": null, "frequency": null}'::jsonb)
      FROM jsonb_array_elements("content"->'SCHEDULE'->'services') AS service
    ),
    '[]'::jsonb
  )
);
