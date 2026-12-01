-- Reverses the local Sprint 04 candidate only after proving no post-apply drift.
-- Run as the migration owner in one transaction. Never run against production
-- without a separately approved window and a fresh state comparison.

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $lock$
BEGIN
  IF NOT pg_catalog.pg_try_advisory_xact_lock(20261121, 4) THEN
    RAISE EXCEPTION 'sprint04_rollback_lock_unavailable';
  END IF;
END
$lock$;

LOCK TABLE
  public.acervo_items,
  public.blog_posts,
  public.reports,
  public.conversations,
  public.conversation_comments,
  public.acervo_collections,
  public.acervo_collection_items,
  public.climate_corridors,
  public.climate_corridor_links,
  public.transparency_links
IN SHARE ROW EXCLUSIVE MODE;

LOCK TABLE public.conversations IN ACCESS EXCLUSIVE MODE;

CREATE TEMP TABLE sprint04_rollback_function_baseline (
  function_oid oid NOT NULL UNIQUE,
  signature text PRIMARY KEY,
  function_definition text NOT NULL
) ON COMMIT DROP;

DO $preflight$
DECLARE
  v_count integer;
  v_row record;
  v_slug text;
  v_status text;
  v_child_count integer;
  v_row_count integer;
  v_title text;
  v_url text;
BEGIN
  IF to_regnamespace('semear_sprint04_private') IS NULL
     OR to_regclass('semear_sprint04_private.editorial_visibility_snapshot') IS NULL
     OR to_regclass('semear_sprint04_private.parent_visibility_snapshot') IS NULL
     OR to_regclass('semear_sprint04_private.function_definition_snapshot') IS NULL
     OR to_regclass('semear_sprint04_private.policy_definition_snapshot') IS NULL THEN
    RAISE EXCEPTION 'sprint04_rollback_snapshot_missing';
  END IF;

  IF (SELECT count(*) FROM semear_sprint04_private.editorial_visibility_snapshot) <> 24
     OR (SELECT count(*) FROM semear_sprint04_private.parent_visibility_snapshot) <> 7
     OR (SELECT count(*) FROM semear_sprint04_private.function_definition_snapshot
         WHERE applied_definition IS NOT NULL) <> 4
     OR (SELECT count(*) FROM semear_sprint04_private.policy_definition_snapshot) <> 22 THEN
    RAISE EXCEPTION 'sprint04_rollback_snapshot_count_mismatch';
  END IF;

  FOR v_row IN
    SELECT * FROM semear_sprint04_private.editorial_visibility_snapshot ORDER BY table_name, record_id
  LOOP
    EXECUTE pg_catalog.format(
      'SELECT slug, status FROM public.%I WHERE id = $1', v_row.table_name
    ) INTO v_slug, v_status USING v_row.record_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    IF v_row_count <> 1 OR v_slug IS DISTINCT FROM v_row.expected_slug OR v_status IS DISTINCT FROM 'archived' THEN
      RAISE EXCEPTION 'sprint04_rollback_status_drift:%.%', v_row.table_name, v_row.record_id;
    END IF;
  END LOOP;

  FOR v_row IN
    SELECT * FROM semear_sprint04_private.parent_visibility_snapshot ORDER BY table_name, record_id
  LOOP
    IF v_row.table_name = 'acervo_collections' THEN
      SELECT c.slug, c.editorial_status,
             (SELECT count(*)::integer FROM public.acervo_collection_items i WHERE i.collection_id = c.id)
        INTO v_slug, v_status, v_child_count
      FROM public.acervo_collections c WHERE c.id = v_row.record_id;
    ELSIF v_row.table_name = 'climate_corridors' THEN
      SELECT c.slug, c.editorial_status,
             (SELECT count(*)::integer FROM public.climate_corridor_links l WHERE l.corridor_id = c.id)
        INTO v_slug, v_status, v_child_count
      FROM public.climate_corridors c WHERE c.id = v_row.record_id;
    ELSE
      SELECT t.title, t.url, t.editorial_status
        INTO v_title, v_url, v_status
      FROM public.transparency_links t WHERE t.id = v_row.record_id;
      IF NOT FOUND OR v_title IS DISTINCT FROM v_row.expected_title OR v_url IS DISTINCT FROM v_row.expected_url
         OR v_status IS DISTINCT FROM 'archived' THEN
        RAISE EXCEPTION 'sprint04_rollback_transparency_drift';
      END IF;
      CONTINUE;
    END IF;

    IF NOT FOUND OR v_slug IS DISTINCT FROM v_row.expected_slug
       OR v_status IS DISTINCT FROM 'archived'
       OR v_child_count IS DISTINCT FROM v_row.expected_child_count THEN
      RAISE EXCEPTION 'sprint04_rollback_parent_or_dependency_drift:%.%', v_row.table_name, v_row.record_id;
    END IF;
  END LOOP;

  WITH expected(table_name, policy_name) AS (
    VALUES
      ('acervo_items','sprint04_restrict_acervo_items'),
      ('blog_posts','sprint04_restrict_blog_posts'),
      ('reports','sprint04_restrict_reports'),
      ('conversations','sprint04_restrict_conversations'),
      ('conversation_comments','sprint04_restrict_conversation_comments'),
      ('acervo_collections','sprint04_restrict_collections'),
      ('acervo_collection_items','sprint04_restrict_collection_items'),
      ('climate_corridors','sprint04_restrict_corridors'),
      ('climate_corridor_links','sprint04_restrict_corridor_links'),
      ('transparency_links','sprint04_restrict_transparency_links')
  )
  SELECT count(*) INTO v_count
  FROM expected e
  JOIN pg_catalog.pg_policy p
    ON p.polrelid = pg_catalog.to_regclass(pg_catalog.format('public.%I', e.table_name))
   AND p.polname = e.policy_name
   AND p.polcmd = 'r'
   AND NOT p.polpermissive;
  IF v_count <> 10 THEN
    RAISE EXCEPTION 'sprint04_rollback_policy_drift';
  END IF;

  IF EXISTS (
    SELECT 1 FROM semear_sprint04_private.function_definition_snapshot s
    LEFT JOIN pg_catalog.pg_proc p ON p.oid = s.function_oid
    WHERE p.oid IS NULL OR pg_catalog.pg_get_functiondef(p.oid) IS DISTINCT FROM s.applied_definition
  ) THEN
    RAISE EXCEPTION 'sprint04_rollback_rpc_drift';
  END IF;

  IF EXISTS (
    (SELECT table_name, policy_name, permissive, roles, cmd, qual, with_check
     FROM semear_sprint04_private.policy_definition_snapshot
     EXCEPT
     SELECT p.tablename, p.policyname, p.permissive,
            ARRAY(SELECT r.role_name FROM pg_catalog.unnest(p.roles) AS r(role_name) ORDER BY r.role_name),
            p.cmd, p.qual, p.with_check
     FROM pg_catalog.pg_policies p
     WHERE p.schemaname='public' AND p.tablename IN (
       'acervo_items','blog_posts','reports','conversations','conversation_comments',
       'acervo_collections','acervo_collection_items','climate_corridors',
       'climate_corridor_links','transparency_links'
     ) AND p.policyname NOT LIKE 'sprint04_restrict_%')
    UNION ALL
    (SELECT p.tablename, p.policyname, p.permissive,
            ARRAY(SELECT r.role_name FROM pg_catalog.unnest(p.roles) AS r(role_name) ORDER BY r.role_name),
            p.cmd, p.qual, p.with_check
     FROM pg_catalog.pg_policies p
     WHERE p.schemaname='public' AND p.tablename IN (
       'acervo_items','blog_posts','reports','conversations','conversation_comments',
       'acervo_collections','acervo_collection_items','climate_corridors',
       'climate_corridor_links','transparency_links'
     ) AND p.policyname NOT LIKE 'sprint04_restrict_%'
     EXCEPT
     SELECT table_name, policy_name, permissive, roles, cmd, qual, with_check
     FROM semear_sprint04_private.policy_definition_snapshot)
  ) THEN
    RAISE EXCEPTION 'sprint04_rollback_existing_policy_drift';
  END IF;

  INSERT INTO pg_temp.sprint04_rollback_function_baseline (function_oid, signature, function_definition)
  SELECT function_oid, signature, function_definition
  FROM semear_sprint04_private.function_definition_snapshot;

  IF NOT (
    pg_catalog.has_table_privilege('anon','public.acervo_items','SELECT')
    AND pg_catalog.has_table_privilege('anon','public.blog_posts','SELECT')
    AND pg_catalog.has_table_privilege('authenticated','public.reports','SELECT')
  ) THEN
    RAISE EXCEPTION 'sprint04_rollback_expected_select_grants_missing';
  END IF;
END
$preflight$;

DO $restore_status$
DECLARE
  v_row record;
  v_changed integer;
  v_ids uuid[];
  v_expected_ids constant uuid[] := ARRAY[
    'a8ad63a3-d6b6-440d-894a-7d94cb44b4bd'::uuid,
    'efd3772d-283c-40c0-988e-11eb613bff5d'::uuid
  ];
  v_trigger_definition text;
  v_function_definition text;
BEGIN
  FOR v_row IN
    SELECT table_name, count(*)::integer AS expected_count
    FROM semear_sprint04_private.editorial_visibility_snapshot
    WHERE table_name <> 'conversations'
    GROUP BY table_name ORDER BY table_name
  LOOP
    EXECUTE pg_catalog.format(
      'UPDATE public.%I AS t SET status = s.previous_status
         FROM semear_sprint04_private.editorial_visibility_snapshot AS s
        WHERE s.table_name = %L AND t.id = s.record_id
          AND t.slug = s.expected_slug AND t.status = ''archived''',
      v_row.table_name, v_row.table_name
    );
    GET DIAGNOSTICS v_changed = ROW_COUNT;
    IF v_changed <> v_row.expected_count THEN
      RAISE EXCEPTION 'sprint04_rollback_status_restore_count_mismatch:%', v_row.table_name;
    END IF;
  END LOOP;

  SELECT array_agg(s.record_id ORDER BY s.record_id) INTO v_ids
  FROM semear_sprint04_private.editorial_visibility_snapshot s
  JOIN public.conversations c ON c.id = s.record_id
  WHERE s.table_name = 'conversations' AND c.status = 'archived'
    AND s.previous_status = 'published' AND c.slug = s.expected_slug
    AND c.meta->>'demo' = 'true';
  IF v_ids IS DISTINCT FROM v_expected_ids THEN
    RAISE EXCEPTION 'sprint04_rollback_conversations_snapshot_mismatch';
  END IF;

  SELECT pg_catalog.pg_get_triggerdef(t.oid), pg_catalog.pg_get_functiondef(p.oid)
  INTO v_trigger_definition, v_function_definition
  FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc p ON p.oid = t.tgfoid
  WHERE t.tgrelid = 'public.conversations'::regclass
    AND t.tgname = 'tr_validate_public_conversation' AND t.tgenabled = 'O'
    AND NOT t.tgisinternal AND t.tgtype = 23
    AND p.oid = pg_catalog.to_regprocedure('public.validate_public_conversation()')
    AND pg_catalog.pg_get_userbyid(p.proowner) = 'postgres' AND NOT p.prosecdef;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sprint04_rollback_conversation_trigger_drift';
  END IF;

  ALTER TABLE public.conversations DISABLE TRIGGER tr_validate_public_conversation;
  WITH restored AS (
    UPDATE public.conversations c SET status = s.previous_status
    FROM semear_sprint04_private.editorial_visibility_snapshot s
    WHERE s.table_name = 'conversations' AND c.id = s.record_id
      AND c.id = ANY(v_expected_ids) AND c.slug = s.expected_slug
      AND c.status = 'archived' AND s.previous_status = 'published'
    RETURNING c.id, c.status
  )
  SELECT array_agg(id ORDER BY id) FILTER (WHERE status = 'published'), count(*)
  INTO v_ids, v_changed FROM restored;
  ALTER TABLE public.conversations ENABLE TRIGGER tr_validate_public_conversation;
  IF v_ids IS DISTINCT FROM v_expected_ids OR v_changed <> 2 OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_trigger t
    WHERE t.tgrelid = 'public.conversations'::regclass
      AND t.tgname = 'tr_validate_public_conversation' AND t.tgenabled = 'O'
      AND pg_catalog.pg_get_triggerdef(t.oid) = v_trigger_definition
      AND pg_catalog.pg_get_functiondef(t.tgfoid) = v_function_definition
  ) THEN
    RAISE EXCEPTION 'sprint04_rollback_conversation_trigger_postflight_failed';
  END IF;

  UPDATE public.acervo_collections c
  SET editorial_status = s.previous_effective_status
  FROM semear_sprint04_private.parent_visibility_snapshot s
  WHERE s.table_name = 'acervo_collections' AND c.id = s.record_id
    AND c.slug = s.expected_slug AND c.editorial_status = 'archived';
  GET DIAGNOSTICS v_changed = ROW_COUNT;
  IF v_changed <> 3 THEN RAISE EXCEPTION 'sprint04_rollback_collection_restore_count_mismatch'; END IF;

  UPDATE public.climate_corridors c
  SET editorial_status = s.previous_effective_status
  FROM semear_sprint04_private.parent_visibility_snapshot s
  WHERE s.table_name = 'climate_corridors' AND c.id = s.record_id
    AND c.slug = s.expected_slug AND c.editorial_status = 'archived';
  GET DIAGNOSTICS v_changed = ROW_COUNT;
  IF v_changed <> 3 THEN RAISE EXCEPTION 'sprint04_rollback_corridor_restore_count_mismatch'; END IF;

  UPDATE public.transparency_links t
  SET editorial_status = s.previous_effective_status
  FROM semear_sprint04_private.parent_visibility_snapshot s
  WHERE s.table_name = 'transparency_links' AND t.id = s.record_id
    AND t.title = s.expected_title AND t.url = s.expected_url AND t.editorial_status = 'archived';
  GET DIAGNOSTICS v_changed = ROW_COUNT;
  IF v_changed <> 1 THEN RAISE EXCEPTION 'sprint04_rollback_transparency_restore_count_mismatch'; END IF;
END
$restore_status$;

DO $restore_functions$
DECLARE
  v_row record;
  v_count integer := 0;
BEGIN
  FOR v_row IN SELECT * FROM pg_temp.sprint04_rollback_function_baseline ORDER BY signature LOOP
    EXECUTE v_row.function_definition;
    v_count := v_count + 1;
  END LOOP;
  IF v_count <> 4 THEN RAISE EXCEPTION 'sprint04_rollback_function_restore_count_mismatch'; END IF;
END
$restore_functions$;

DROP POLICY sprint04_restrict_acervo_items ON public.acervo_items;
DROP POLICY sprint04_restrict_blog_posts ON public.blog_posts;
DROP POLICY sprint04_restrict_reports ON public.reports;
DROP POLICY sprint04_restrict_conversations ON public.conversations;
DROP POLICY sprint04_restrict_conversation_comments ON public.conversation_comments;
DROP POLICY sprint04_restrict_collections ON public.acervo_collections;
DROP POLICY sprint04_restrict_collection_items ON public.acervo_collection_items;
DROP POLICY sprint04_restrict_corridors ON public.climate_corridors;
DROP POLICY sprint04_restrict_corridor_links ON public.climate_corridor_links;
DROP POLICY sprint04_restrict_transparency_links ON public.transparency_links;

ALTER TABLE public.acervo_collections DROP CONSTRAINT acervo_collections_editorial_status_check;
ALTER TABLE public.acervo_collections DROP COLUMN editorial_status;
ALTER TABLE public.climate_corridors DROP CONSTRAINT climate_corridors_editorial_status_check;
ALTER TABLE public.climate_corridors DROP COLUMN editorial_status;
ALTER TABLE public.transparency_links DROP CONSTRAINT transparency_links_editorial_status_check;
ALTER TABLE public.transparency_links DROP COLUMN editorial_status;

DROP TABLE semear_sprint04_private.editorial_visibility_snapshot;
DROP TABLE semear_sprint04_private.parent_visibility_snapshot;
DROP TABLE semear_sprint04_private.function_definition_snapshot;
DO $policy_restore_postflight$
BEGIN
  IF EXISTS (
    (SELECT table_name, policy_name, permissive, roles, cmd, qual, with_check
     FROM semear_sprint04_private.policy_definition_snapshot
     EXCEPT
     SELECT p.tablename, p.policyname, p.permissive,
            ARRAY(SELECT r.role_name FROM pg_catalog.unnest(p.roles) AS r(role_name) ORDER BY r.role_name),
            p.cmd, p.qual, p.with_check
     FROM pg_catalog.pg_policies p
     WHERE p.schemaname='public' AND p.tablename IN (
       'acervo_items','blog_posts','reports','conversations','conversation_comments',
       'acervo_collections','acervo_collection_items','climate_corridors',
       'climate_corridor_links','transparency_links'
     ))
    UNION ALL
    (SELECT p.tablename, p.policyname, p.permissive,
            ARRAY(SELECT r.role_name FROM pg_catalog.unnest(p.roles) AS r(role_name) ORDER BY r.role_name),
            p.cmd, p.qual, p.with_check
     FROM pg_catalog.pg_policies p
     WHERE p.schemaname='public' AND p.tablename IN (
       'acervo_items','blog_posts','reports','conversations','conversation_comments',
       'acervo_collections','acervo_collection_items','climate_corridors',
       'climate_corridor_links','transparency_links'
     )
     EXCEPT
     SELECT table_name, policy_name, permissive, roles, cmd, qual, with_check
     FROM semear_sprint04_private.policy_definition_snapshot)
  ) THEN
    RAISE EXCEPTION 'sprint04_rollback_policy_postflight_mismatch';
  END IF;
END
$policy_restore_postflight$;
DROP TABLE semear_sprint04_private.policy_definition_snapshot;
DROP SCHEMA semear_sprint04_private;

DO $postflight$
DECLARE
  v_row record;
BEGIN
  FOR v_row IN SELECT * FROM pg_temp.sprint04_rollback_function_baseline LOOP
    IF pg_catalog.pg_get_functiondef(v_row.function_oid) IS DISTINCT FROM v_row.function_definition THEN
      RAISE EXCEPTION 'sprint04_rollback_function_postflight_mismatch:%', v_row.signature;
    END IF;
  END LOOP;
  IF to_regnamespace('semear_sprint04_private') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polname LIKE 'sprint04_restrict_%')
     OR EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND column_name='editorial_status'
         AND table_name IN ('acervo_collections','climate_corridors','transparency_links')
     ) THEN
    RAISE EXCEPTION 'sprint04_rollback_catalog_postflight_mismatch';
  END IF;
  IF (SELECT count(*) FROM public.acervo_items WHERE id IN (
        'f8e9108a-f982-451f-bf56-f9218642de68','149f7398-a16f-4690-b1fc-97b65d911fda',
        '8b54868c-aaa8-4c75-a118-d190214a836f','2738455e-2f44-4e09-bfa7-330d0ce937bc',
        '441eaa35-d598-4be6-a06a-2ecf75065090','900a6295-6e45-4566-9736-498103fa4f1d',
        'e8650b5b-01e7-4d08-927f-bc49fadf582c','999e5a6f-7003-4f6a-9e9a-d2d1233bd81c',
        'f3e3279c-90ed-45a7-8d6e-7bb9d47d524b','cc1edc98-3dc6-4dce-8cce-e6a415fb37c0',
        'f515d781-baf6-4293-8a58-9bec54dcd8aa','cda5e179-3115-44ba-9011-a27a88cc4c3a',
        '6a37268f-e733-4b38-8099-a25c7ae13e63','93048a8f-7580-4127-a6dc-4446f50bf5ca',
        '23fc7c5b-c235-4ae4-b5ca-3f81df48b980','a4e89fe6-e69b-4ec1-9452-19b8d0ebc50e',
        '8bcf84d9-1060-454e-a769-8ce805bc7278','89b927d9-e4c6-48c3-bc5f-0111559a0463'
      ) AND status='published') <> 18 THEN
    RAISE EXCEPTION 'sprint04_rollback_acervo_status_postflight_mismatch';
  END IF;
  IF (SELECT count(*) FROM public.blog_posts WHERE id IN (
        'c8a5ee69-8fde-4e3e-9050-d530d34347be','377c76dc-43c7-4016-b268-f1c4c8d64cba',
        'e67f85b4-2469-4cd8-916d-afb1dd374824'
      ) AND status='published') <> 3
     OR (SELECT count(*) FROM public.conversations WHERE id IN (
        'efd3772d-283c-40c0-988e-11eb613bff5d','a8ad63a3-d6b6-440d-894a-7d94cb44b4bd'
      ) AND status='published') <> 2
     OR (SELECT count(*) FROM public.reports WHERE id='61b2bcba-3491-415c-8b3f-e5cfe374f6cc' AND status='published') <> 1 THEN
    RAISE EXCEPTION 'sprint04_rollback_status_postflight_mismatch';
  END IF;
END
$postflight$;

COMMIT;
