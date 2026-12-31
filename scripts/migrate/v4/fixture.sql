-- Session-local legacy source, independent of the destination data.
CREATE TEMP TABLE "RichText" (LIKE public."RichText");
CREATE TEMP TABLE "Novel" (LIKE public."Novel" INCLUDING DEFAULTS);
CREATE TEMP TABLE "Volume" (LIKE public."Volume");
CREATE TEMP TABLE "Chapter" (LIKE public."Chapter");
CREATE TEMP TABLE "Comment" (LIKE public."Comment" INCLUDING DEFAULTS);
CREATE TEMP TABLE "User" ("clerkId" text PRIMARY KEY);

INSERT INTO "RichText" (id, text, html, markdown)
SELECT id, body, '<p>' || body || '</p>', body FROM (VALUES
  (31, 'Rehearsal novel synopsis'),
  (32, 'The lantern flickered twice.'),
  (33, 'Early access content'),
  (34, 'Unpublished draft')
) AS stories(id, body);

INSERT INTO "Novel" (id, slug, title, thumbnail, "createdAt", "publishedAt", "updatedAt", "richTextId")
VALUES (17, 'a-boy-who-was-left-behind-in-a-dungeon', 'Rehearsal Novel', '/logo/jellyfish-v4.png',
        '2024-01-01', '2024-01-02', '2024-02-01', 31);

INSERT INTO "Volume" (id, "novelId", number, title, "createdAt", "publishedAt", "updatedAt") VALUES
  (10, 17, 1, 'First', '2024-01-01', '2024-01-02', '2024-01-03'),
  (11, 17, 2, 'Second', '2024-01-03', NULL, '2024-01-04');

-- Distinguish primary key, global reading order and volume-local number.
INSERT INTO "Chapter" (id, "novelId", "volumeId", "richTextId", serial, number,
                       slug, title, premium, "createdAt", "publishedAt", "updatedAt") VALUES
  (80, 17, 10, 32, 40, 1, 'the-boy-who-was-2ada-1-1', 'The lantern', false,
   '2024-01-02', '2024-01-02 12:34:56.789', '2024-01-03'),
  (72, 17, 10, 33, 41, 2, 'raise-your-rank-32ac-1-2', 'The stairs', true,
   '2024-01-03', '2024-01-04 01:23:45.123', '2024-01-05'),
  (86, 17, 11, 34, 42, 1, 'chapter-42-draft', 'A new beginning', true,
   '2024-01-05', NULL, '2024-01-06');

INSERT INTO "User" VALUES ('user_legacy_z'), ('user_legacy_a');
INSERT INTO "Comment" (id, "novelId", "userId", content, "createdAt", "updatedAt", "isHidden", "isEdited") VALUES
  (91, 17, 'user_legacy_z', 'First reader', '2024-01-03', '2024-01-03', false, false),
  (92, 17, 'user_legacy_a', 'Hidden reply', '2024-01-04', '2024-01-04', true, false),
  (95, 17, 'user_legacy_z', 'Edited reply', '2024-01-04', '2024-01-05', false, true);
