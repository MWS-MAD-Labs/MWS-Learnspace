-- The subjects of an IEP come from the subjects of Central: give each chosen subject the id of the subject with the same name; a name with no match keeps its name and has no id.
UPDATE "iep_programs" AS p
SET "content" = jsonb_set(
  p."content",
  '{SERVICES,subjects}',
  COALESCE(
    (
      SELECT jsonb_agg(
        entry.value || jsonb_build_object('subject_id', (SELECT s."id" FROM "subjects" s WHERE s."name_key" = lower(btrim(regexp_replace(entry.value ->> 'subject', '\s+', ' ', 'g'))) LIMIT 1))
        ORDER BY entry.ordinality
      )
      FROM jsonb_array_elements(p."content" -> 'SERVICES' -> 'subjects') WITH ORDINALITY AS entry(value, ordinality)
    ),
    '[]'::jsonb
  )
)
WHERE jsonb_typeof(p."content" -> 'SERVICES' -> 'subjects') = 'array';

-- The list of subjects is Central's now.
DELETE FROM "iep_catalog_items" WHERE "kind" = 'SUBJECT';
