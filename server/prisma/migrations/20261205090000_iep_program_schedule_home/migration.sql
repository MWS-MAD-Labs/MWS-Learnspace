-- A scheduled service has the days it is given on and whether the modification and the accommodation are as the services say, in place of
-- a time written in words. A duration or a frequency written before as words was cleared by the migration before this one.
UPDATE "iep_programs"
SET "content" = jsonb_set(
  "content",
  '{SCHEDULE,services}',
  COALESCE(
    (
      SELECT jsonb_agg((service - 'time') || '{"days": [], "modification": false, "accommodation": false}'::jsonb)
      FROM jsonb_array_elements("content"->'SCHEDULE'->'services') AS service
    ),
    '[]'::jsonb
  )
);

-- The support at home is a list of headings with what is asked of the family: "Heading - what to do". The words before the first " – " or
-- " - " are the heading, the rest is the text; with neither, the whole is the text.
UPDATE "iep_programs"
SET "content" = jsonb_set(
  "content",
  '{HOME}',
  jsonb_build_object(
    'items',
    COALESCE(
      (
        SELECT jsonb_agg(
          CASE
            WHEN position(' – ' in point) > 0 THEN jsonb_build_object('title', btrim(split_part(point, ' – ', 1)), 'text', btrim(substr(point, position(' – ' in point) + 3)))
            WHEN position(' - ' in point) > 0 THEN jsonb_build_object('title', btrim(split_part(point, ' - ', 1)), 'text', btrim(substr(point, position(' - ' in point) + 3)))
            ELSE jsonb_build_object('title', '', 'text', point)
          END
        )
        FROM jsonb_array_elements_text("content"->'HOME'->'points') AS point
      ),
      '[]'::jsonb
    )
  )
);
