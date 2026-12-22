-- Plan IEP: the strengths and the needs of the performance are two lists, as in the document of the school, and the impact
-- belongs to an area of need. Each old row { area, strengths, needs, impact } goes into both lists; an empty part is left out.
UPDATE "iep_programs" AS p
SET "content" = jsonb_set(
  p."content",
  '{PERFORMANCE}',
  jsonb_build_object(
    'assessments', COALESCE(p."content"->'PERFORMANCE'->'assessments', '""'::jsonb),
    'strengths', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('area', a->>'area', 'text', a->>'strengths') ORDER BY i)
      FROM jsonb_array_elements(p."content"->'PERFORMANCE'->'areas') WITH ORDINALITY AS t(a, i)
      WHERE COALESCE(a->>'strengths', '') <> ''
    ), '[]'::jsonb),
    'needs', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('area', a->>'area', 'text', COALESCE(a->>'needs', ''), 'impact', COALESCE(a->>'impact', '')) ORDER BY i)
      FROM jsonb_array_elements(p."content"->'PERFORMANCE'->'areas') WITH ORDINALITY AS t(a, i)
      WHERE COALESCE(a->>'needs', '') <> '' OR COALESCE(a->>'impact', '') <> ''
    ), '[]'::jsonb)
  )
)
WHERE jsonb_typeof(p."content"->'PERFORMANCE'->'areas') = 'array';
