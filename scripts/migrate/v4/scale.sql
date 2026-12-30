-- Run only through scale.mjs on an empty local legacy database.
-- Generated paragraphs stay distinct after inserting or moving neighboring paragraphs.
WITH bodies AS (
  SELECT n, string_agg('Passage ' || i || ' in story ' || n || '. ' ||
    'A river curved under the stone bridge. On the far bank, the light of a lantern began to fade.',
    E'\n\n' ORDER BY i) AS body
  FROM generate_series(1,1090) AS n CROSS JOIN generate_series(1,73) AS i
  GROUP BY n
)
INSERT INTO "RichText"(id,text,html,markdown)
SELECT n, replace(body,E'\n\n',E'\n'), '<p>' || replace(body,E'\n\n',E'</p>\n<p>') || '</p>', body
FROM bodies;

-- Six dated novels, ten undated novels with chapters and three empty titles.
INSERT INTO "Novel"(id,title,slug,thumbnail,"richTextId","publishedAt")
SELECT n, 'Rehearsal novel ' || n, 'test-book-' || n,
  CASE WHEN n <= 9 THEN '/logo/jellyfish-v4.png' END, n,
  CASE WHEN n <= 6 THEN timestamp '2024-01-01' END
FROM generate_series(1,19) AS n;

INSERT INTO "Volume"(id,"novelId",number)
SELECT v, CASE WHEN v <= 48 THEN (v-1)/3+1 ELSE 17+(v-49)%3 END,
  CASE WHEN v <= 48 THEN (v-1)%3+1 ELSE (v-49)/3+1 END
FROM generate_series(1,55) AS v;

WITH chapters AS (
  SELECT n, least((n-1)/66+1,16) AS book FROM generate_series(1,1061) AS n
)
INSERT INTO "Chapter"(id,"novelId","volumeId","richTextId",serial,number,title,slug,premium,"publishedAt")
SELECT n, book, 3*(book-1)+least((n-1-66*(book-1))/22,2)+1, n+19,
  n-66*(book-1), n-66*(book-1)-22*least((n-1-66*(book-1))/22,2),
  'Test chapter ' || n, 'test-chapter-' || n, n > 749,
  CASE WHEN n <= 1057 THEN timestamp '2025-11-04 16:57:50.215' - (1057-n)*interval '1 hour' END
FROM chapters;

-- Deliberately retain the ten unreferenced rich texts. Discussion is tested separately.
SELECT setval(pg_get_serial_sequence('"RichText"', 'id'), 1090);
SELECT setval(pg_get_serial_sequence('"Novel"', 'id'), 19);
SELECT setval(pg_get_serial_sequence('"Volume"', 'id'), 55);
SELECT setval(pg_get_serial_sequence('"Chapter"', 'id'), 1061);
