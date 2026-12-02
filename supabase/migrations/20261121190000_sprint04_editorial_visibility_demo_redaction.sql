-- SEMEAR Sprint 04: reversible editorial visibility for the 31 approved demo rows.
-- Candidate only. Do not apply to the hosted Supabase project without separate approval.
-- The entire preflight, snapshot, status transition, policy change and RPC hardening
-- runs in one transaction. No content or relationship rows are deleted.

BEGIN;

DO $lock$
BEGIN
  IF NOT pg_catalog.pg_try_advisory_xact_lock(20261121, 4) THEN
    RAISE EXCEPTION 'sprint04_migration_lock_unavailable';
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

CREATE TEMP TABLE sprint04_expected_status (
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  expected_slug text NOT NULL,
  expected_status text NOT NULL,
  require_demo_metadata boolean NOT NULL DEFAULT false,
  PRIMARY KEY (table_name, record_id)
) ON COMMIT DROP;

INSERT INTO pg_temp.sprint04_expected_status
  (table_name, record_id, expected_slug, expected_status, require_demo_metadata)
VALUES
  ('acervo_items','f8e9108a-f982-451f-bf56-f9218642de68','demo-acervo-artigo-1','published',true),
  ('acervo_items','149f7398-a16f-4690-b1fc-97b65d911fda','demo-acervo-artigo-2','published',true),
  ('acervo_items','8b54868c-aaa8-4c75-a118-d190214a836f','demo-acervo-artigo-3','published',true),
  ('acervo_items','2738455e-2f44-4e09-bfa7-330d0ce937bc','demo-acervo-artigo-4','published',true),
  ('acervo_items','441eaa35-d598-4be6-a06a-2ecf75065090','demo-acervo-artigo-5','published',true),
  ('acervo_items','900a6295-6e45-4566-9736-498103fa4f1d','demo-acervo-artigo-6','published',true),
  ('acervo_items','e8650b5b-01e7-4d08-927f-bc49fadf582c','demo-acervo-artigo-7','published',true),
  ('acervo_items','999e5a6f-7003-4f6a-9e9a-d2d1233bd81c','demo-acervo-artigo-8','published',true),
  ('acervo_items','f3e3279c-90ed-45a7-8d6e-7bb9d47d524b','demo-acervo-news-1','published',true),
  ('acervo_items','cc1edc98-3dc6-4dce-8cce-e6a415fb37c0','demo-acervo-news-2','published',true),
  ('acervo_items','f515d781-baf6-4293-8a58-9bec54dcd8aa','demo-acervo-news-3','published',true),
  ('acervo_items','cda5e179-3115-44ba-9011-a27a88cc4c3a','demo-acervo-news-4','published',true),
  ('acervo_items','6a37268f-e733-4b38-8099-a25c7ae13e63','demo-acervo-news-5','published',true),
  ('acervo_items','93048a8f-7580-4127-a6dc-4446f50bf5ca','demo-acervo-news-6','published',true),
  ('acervo_items','23fc7c5b-c235-4ae4-b5ca-3f81df48b980','demo-acervo-news-7','published',true),
  ('acervo_items','a4e89fe6-e69b-4ec1-9452-19b8d0ebc50e','demo-acervo-video-1','published',true),
  ('acervo_items','8bcf84d9-1060-454e-a769-8ce805bc7278','demo-acervo-video-2','published',true),
  ('acervo_items','89b927d9-e4c6-48c3-bc5f-0111559a0463','demo-acervo-video-3','published',true),
  ('blog_posts','c8a5ee69-8fde-4e3e-9050-d530d34347be','demo-blog-analise-dados-setembro','published',false),
  ('blog_posts','377c76dc-43c7-4016-b268-f1c4c8d64cba','demo-blog-entrevista-lideranca-comunitaria','published',false),
  ('blog_posts','e67f85b4-2469-4cd8-916d-afb1dd374824','demo-blog-tutorial-instalacao','published',false),
  ('conversations','efd3772d-283c-40c0-988e-11eb613bff5d','roda-de-conversa-caju-2024','published',true),
  ('conversations','a8ad63a3-d6b6-440d-894a-7d94cb44b4bd','roda-de-conversa-volta-redonda-2024','published',true),
  ('reports','61b2bcba-3491-415c-8b3f-e5cfe374f6cc','admin-fixture-relatorio-teste','published',false);

CREATE TEMP TABLE sprint04_expected_parents (
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  expected_slug text NOT NULL,
  expected_child_count integer NOT NULL,
  require_demo_metadata boolean NOT NULL DEFAULT false,
  PRIMARY KEY (table_name, record_id)
) ON COMMIT DROP;

INSERT INTO pg_temp.sprint04_expected_parents
  (table_name, record_id, expected_slug, expected_child_count, require_demo_metadata)
VALUES
  ('acervo_collections','7f51fd7d-dd67-4aa8-af61-0a24ac21e4ff','demo-dossie-justica-climatica',4,false),
  ('acervo_collections','d70d2df5-b966-45ad-b97f-5df3b54623ab','demo-dossie-memoria-industrial-vr',3,false),
  ('acervo_collections','bd8b21d1-d002-42e6-8e11-38d89dc8c8cc','demo-dossie-tecnologias-monitoramento',1,false),
  ('climate_corridors','9cfdf313-086d-4a7c-ba64-eca79e52c1a7','caminho-do-caju',3,true),
  ('climate_corridors','55784a38-9cc9-46d9-9111-20058006ce30','corredor-av-brasil',1,true),
  ('climate_corridors','269e843a-d0fb-421b-9373-6793b781b3a3','eixo-vila-santa-cecilia',3,true);

-- Exact production policy catalog baseline. Comparing the complete catalog
-- makes unexpected names, roles, command, permissiveness, USING, or CHECK
-- expressions fail closed before any persistent DDL or data transition.
CREATE TEMP TABLE sprint04_expected_policies (
  table_name text NOT NULL,
  policy_name name NOT NULL,
  permissive text NOT NULL,
  roles name[] NOT NULL,
  cmd text NOT NULL,
  qual text,
  with_check text,
  PRIMARY KEY (table_name, policy_name)
) ON COMMIT DROP;

INSERT INTO pg_temp.sprint04_expected_policies
  (table_name, policy_name, permissive, roles, cmd, qual, with_check)
VALUES
  ('acervo_collection_items','Public read collection items','PERMISSIVE',ARRAY['public']::name[],'SELECT','true',NULL),
  ('acervo_collections','Public read collections','PERMISSIVE',ARRAY['public']::name[],'SELECT','true',NULL),
  ('acervo_items','acervo_items_admin_all','PERMISSIVE',ARRAY['authenticated']::name[],'ALL','is_admin()','is_admin()'),
  ('acervo_items','acervo_items_select_public','PERMISSIVE',ARRAY['anon','authenticated']::name[],'SELECT','(((status = ''published''::text) AND ((publish_at IS NULL) OR (publish_at <= now()))) OR is_admin())',NULL),
  ('blog_posts','blog_posts_admin_all','PERMISSIVE',ARRAY['authenticated']::name[],'ALL','is_admin()','is_admin()'),
  ('blog_posts','blog_posts_select_public','PERMISSIVE',ARRAY['anon','authenticated']::name[],'SELECT','(((status = ''published''::text) AND ((publish_at IS NULL) OR (publish_at <= now()))) OR is_admin())',NULL),
  ('climate_corridor_links','Público pode ver links de corredores climáticos','PERMISSIVE',ARRAY['anon','authenticated']::name[],'SELECT','true',NULL),
  ('climate_corridors','Público pode ver corredores climáticos','PERMISSIVE',ARRAY['anon','authenticated']::name[],'SELECT','true',NULL),
  ('conversation_comments','Público pode ver comentários publicados','PERMISSIVE',ARRAY['anon','authenticated']::name[],'SELECT','((is_hidden = false) AND (moderation_status = ''published''::text))',NULL),
  ('conversation_comments','Service role acesso total','PERMISSIVE',ARRAY['public']::name[],'ALL','(auth.role() = ''service_role''::text)','(auth.role() = ''service_role''::text)'),
  ('conversation_comments','Visualização pública de comentários','PERMISSIVE',ARRAY['public']::name[],'SELECT','((is_hidden = false) AND (moderation_status = ''published''::text))',NULL),
  ('conversation_comments','conversation_comments_admin_all','PERMISSIVE',ARRAY['authenticated']::name[],'ALL','( SELECT is_admin() AS is_admin)','( SELECT is_admin() AS is_admin)'),
  ('conversations','conversations_admin_delete','PERMISSIVE',ARRAY['authenticated']::name[],'DELETE','is_admin()',NULL),
  ('conversations','conversations_admin_insert','PERMISSIVE',ARRAY['authenticated']::name[],'INSERT',NULL,'is_admin()'),
  ('conversations','conversations_admin_update','PERMISSIVE',ARRAY['authenticated']::name[],'UPDATE','is_admin()','is_admin()'),
  ('conversations','conversations_select_public','PERMISSIVE',ARRAY['anon','authenticated']::name[],'SELECT','((status = ''published''::text) OR is_admin())',NULL),
  ('reports','reports_admin_delete','PERMISSIVE',ARRAY['authenticated']::name[],'DELETE','is_admin()',NULL),
  ('reports','reports_admin_insert','PERMISSIVE',ARRAY['authenticated']::name[],'INSERT',NULL,'is_admin()'),
  ('reports','reports_admin_update','PERMISSIVE',ARRAY['authenticated']::name[],'UPDATE','is_admin()','is_admin()'),
  ('reports','reports_select_public','PERMISSIVE',ARRAY['anon','authenticated']::name[],'SELECT','((status = ''published''::text) OR ( SELECT is_admin() AS is_admin))',NULL),
  ('reports','reports_write_service_role','PERMISSIVE',ARRAY['service_role']::name[],'ALL','true','true'),
  ('transparency_links','transparency_links_select_public','PERMISSIVE',ARRAY['anon','authenticated']::name[],'SELECT','true',NULL);

DO $preflight$
DECLARE
  v_expected record;
  v_slug text;
  v_status text;
  v_demo text;
  v_featured boolean;
  v_children integer;
  v_policy_count integer;
  v_rls_count integer;
  v_row_count integer;
  v_title text;
  v_url text;
  v_policy_drift text;
BEGIN
  IF current_setting('server_version_num')::integer < 170000 THEN
    RAISE EXCEPTION 'sprint04_requires_postgresql_17';
  END IF;

  IF (SELECT count(*) FROM pg_temp.sprint04_expected_status) <> 24
     OR (SELECT count(*) FROM pg_temp.sprint04_expected_parents) <> 6 THEN
    RAISE EXCEPTION 'sprint04_fixture_matrix_size_mismatch';
  END IF;

  IF to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'sprint04_is_admin_missing';
  END IF;
  IF (SELECT p.prosecdef
      FROM pg_catalog.pg_proc p
      WHERE p.oid = pg_catalog.to_regprocedure('public.is_admin()')) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'sprint04_is_admin_security_mode_drift';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'sprint04_expected_supabase_roles_missing';
  END IF;

  IF to_regnamespace('semear_sprint04_private') IS NOT NULL THEN
    RAISE EXCEPTION 'sprint04_private_schema_already_exists';
  END IF;

  IF to_regprocedure('public.search_all(text,integer)') IS NULL
     OR to_regprocedure('public.get_top_shared_items(integer)') IS NULL
     OR to_regprocedure('public.get_ops_kpis_7d()') IS NULL
     OR to_regprocedure('public.get_ops_kpis_month(integer,integer)') IS NULL THEN
    RAISE EXCEPTION 'sprint04_rpc_snapshot_dependency_missing';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('public.search_all(text,integer)', false),
      ('public.get_top_shared_items(integer)', true),
      ('public.get_ops_kpis_7d()', true),
      ('public.get_ops_kpis_month(integer,integer)', true)
    ) AS expected(signature, security_definer)
    JOIN pg_catalog.pg_proc p
      ON p.oid = pg_catalog.to_regprocedure(expected.signature)
    WHERE p.prosecdef IS DISTINCT FROM expected.security_definer
  ) THEN
    RAISE EXCEPTION 'sprint04_rpc_security_mode_precondition_failed';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('acervo_collections','climate_corridors','transparency_links')
      AND column_name = 'editorial_status'
  ) THEN
    RAISE EXCEPTION 'sprint04_editorial_status_column_already_exists';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_policy
    WHERE polname IN (
      'sprint04_restrict_acervo_items',
      'sprint04_restrict_blog_posts',
      'sprint04_restrict_reports',
      'sprint04_restrict_conversations',
      'sprint04_restrict_conversation_comments',
      'sprint04_restrict_collections',
      'sprint04_restrict_collection_items',
      'sprint04_restrict_corridors',
      'sprint04_restrict_corridor_links',
      'sprint04_restrict_transparency_links'
    )
  ) THEN
    RAISE EXCEPTION 'sprint04_policy_name_conflict';
  END IF;

  SELECT count(*) INTO v_rls_count
  FROM pg_catalog.pg_class c
  WHERE c.oid IN (
    to_regclass('public.acervo_items'),
    to_regclass('public.blog_posts'),
    to_regclass('public.reports'),
    to_regclass('public.conversations'),
    to_regclass('public.conversation_comments'),
    to_regclass('public.acervo_collections'),
    to_regclass('public.acervo_collection_items'),
    to_regclass('public.climate_corridors'),
    to_regclass('public.climate_corridor_links'),
    to_regclass('public.transparency_links')
  ) AND c.relrowsecurity;
  IF v_rls_count <> 10 THEN
    RAISE EXCEPTION 'sprint04_rls_disabled_or_table_missing';
  END IF;

  FOR v_expected IN
    SELECT * FROM pg_temp.sprint04_expected_status ORDER BY table_name, record_id
  LOOP
    EXECUTE pg_catalog.format(
      'SELECT t.slug, t.status, CASE WHEN $1 THEN (pg_catalog.to_jsonb(t)->''meta''->>''demo'') ELSE NULL END
         FROM public.%I AS t WHERE t.id = $2',
      v_expected.table_name
    )
    INTO v_slug, v_status, v_demo
    USING v_expected.require_demo_metadata, v_expected.record_id;
    GET DIAGNOSTICS v_row_count = ROW_COUNT;

    IF v_row_count <> 1
       OR v_slug IS DISTINCT FROM v_expected.expected_slug
       OR v_status IS DISTINCT FROM v_expected.expected_status
       OR (v_expected.require_demo_metadata AND v_demo IS DISTINCT FROM 'true') THEN
      RAISE EXCEPTION 'sprint04_status_row_drift:%.%', v_expected.table_name, v_expected.record_id;
    END IF;
  END LOOP;

  FOR v_expected IN
    SELECT * FROM pg_temp.sprint04_expected_parents ORDER BY table_name, record_id
  LOOP
    IF v_expected.table_name = 'acervo_collections' THEN
      SELECT c.slug, c.featured,
             (SELECT count(*)::integer FROM public.acervo_collection_items i WHERE i.collection_id = c.id)
      INTO v_slug, v_featured, v_children
      FROM public.acervo_collections c WHERE c.id = v_expected.record_id;
      v_demo := NULL;
    ELSE
      SELECT c.slug, c.featured,
             (pg_catalog.to_jsonb(c)->'meta'->>'demo'),
             (SELECT count(*)::integer FROM public.climate_corridor_links l WHERE l.corridor_id = c.id)
      INTO v_slug, v_featured, v_demo, v_children
      FROM public.climate_corridors c WHERE c.id = v_expected.record_id;
    END IF;

    IF NOT FOUND
       OR v_slug IS DISTINCT FROM v_expected.expected_slug
       OR v_featured IS DISTINCT FROM true
       OR v_children IS DISTINCT FROM v_expected.expected_child_count
       OR (v_expected.require_demo_metadata AND v_demo IS DISTINCT FROM 'true') THEN
      RAISE EXCEPTION 'sprint04_parent_or_dependency_drift:%.%', v_expected.table_name, v_expected.record_id;
    END IF;
  END LOOP;

  SELECT t.title, t.url INTO v_title, v_url
  FROM public.transparency_links t
  WHERE t.id = 'ea5eb09e-16ea-e24b-ff6e-08a0f1a79a41'::uuid;
  IF NOT FOUND
     OR v_title IS DISTINCT FROM 'Ato de Formalização da Emenda'
     OR v_url IS DISTINCT FROM 'https://example.com/ato-oficial.pdf' THEN
    RAISE EXCEPTION 'sprint04_transparency_link_drift';
  END IF;

  IF (SELECT count(*) FROM public.conversation_comments c
      WHERE c.conversation_id IN (
        'efd3772d-283c-40c0-988e-11eb613bff5d'::uuid,
        'a8ad63a3-d6b6-440d-894a-7d94cb44b4bd'::uuid
      )) <> 0 THEN
    RAISE EXCEPTION 'sprint04_demo_conversation_comment_dependency_drift';
  END IF;

  SELECT r.pdf_url::text, r.pdf_asset_id::text INTO v_url, v_title
  FROM public.reports r
  WHERE r.id = '61b2bcba-3491-415c-8b3f-e5cfe374f6cc'::uuid;
  IF NOT FOUND OR v_url IS NOT NULL OR v_title IS NOT NULL THEN
    RAISE EXCEPTION 'sprint04_report_fixture_asset_drift';
  END IF;

  WITH actual AS (
    SELECT p.tablename AS table_name, p.policyname AS policy_name, p.permissive,
           ARRAY(SELECT r.role_name FROM pg_catalog.unnest(p.roles) AS r(role_name) ORDER BY r.role_name) AS roles,
           p.cmd, p.qual, p.with_check
    FROM pg_catalog.pg_policies p
    WHERE p.schemaname='public' AND p.tablename IN (
      'acervo_items','blog_posts','reports','conversations','conversation_comments',
      'acervo_collections','acervo_collection_items','climate_corridors',
      'climate_corridor_links','transparency_links'
    )
  ), differences AS (
    (SELECT table_name, policy_name, permissive, roles, cmd, qual, with_check
     FROM pg_temp.sprint04_expected_policies
     EXCEPT SELECT table_name, policy_name, permissive, roles, cmd, qual, with_check FROM actual)
    UNION ALL
    (SELECT table_name, policy_name, permissive, roles, cmd, qual, with_check FROM actual
     EXCEPT SELECT table_name, policy_name, permissive, roles, cmd, qual, with_check
     FROM pg_temp.sprint04_expected_policies)
  )
  SELECT string_agg(DISTINCT table_name || '.' || policy_name, ', ' ORDER BY table_name || '.' || policy_name)
  INTO v_policy_drift FROM differences;
  IF (SELECT count(*) FROM pg_temp.sprint04_expected_policies) <> 22
     OR v_policy_drift IS NOT NULL THEN
    RAISE EXCEPTION 'sprint04_policy_catalog_drift'
      USING DETAIL = 'policy keys differing from approved catalog: ' || COALESCE(v_policy_drift, 'unknown');
  END IF;
END
$preflight$;

CREATE SCHEMA semear_sprint04_private;
REVOKE ALL ON SCHEMA semear_sprint04_private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE semear_sprint04_private.editorial_visibility_snapshot (
  table_name text NOT NULL CHECK (table_name IN ('acervo_items','blog_posts','conversations','reports')),
  record_id uuid NOT NULL,
  previous_status text NOT NULL CHECK (previous_status = 'published'),
  expected_slug text NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  PRIMARY KEY (table_name, record_id)
);
CREATE TABLE semear_sprint04_private.parent_visibility_snapshot (
  table_name text NOT NULL CHECK (table_name IN ('acervo_collections','climate_corridors','transparency_links')),
  record_id uuid NOT NULL,
  previous_effective_status text NOT NULL CHECK (previous_effective_status = 'published'),
  expected_slug text,
  expected_child_count integer,
  expected_title text,
  expected_url text,
  captured_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  PRIMARY KEY (table_name, record_id),
  CHECK ((table_name = 'transparency_links' AND expected_title IS NOT NULL AND expected_url IS NOT NULL)
      OR (table_name <> 'transparency_links' AND expected_slug IS NOT NULL AND expected_child_count IS NOT NULL))
);
CREATE TABLE semear_sprint04_private.function_definition_snapshot (
  function_oid oid NOT NULL UNIQUE,
  signature text PRIMARY KEY,
  function_definition text NOT NULL,
  applied_definition text,
  captured_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
CREATE TABLE semear_sprint04_private.policy_definition_snapshot (
  table_name text NOT NULL,
  policy_name name NOT NULL,
  permissive text NOT NULL,
  roles name[] NOT NULL,
  cmd text NOT NULL,
  qual text,
  with_check text,
  captured_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
  PRIMARY KEY (table_name, policy_name)
);
ALTER TABLE semear_sprint04_private.editorial_visibility_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE semear_sprint04_private.parent_visibility_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE semear_sprint04_private.function_definition_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE semear_sprint04_private.policy_definition_snapshot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE semear_sprint04_private.editorial_visibility_snapshot,
  semear_sprint04_private.parent_visibility_snapshot,
  semear_sprint04_private.function_definition_snapshot,
  semear_sprint04_private.policy_definition_snapshot
FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO semear_sprint04_private.editorial_visibility_snapshot (table_name, record_id, previous_status, expected_slug)
SELECT table_name, record_id, expected_status, expected_slug
FROM pg_temp.sprint04_expected_status;

INSERT INTO semear_sprint04_private.parent_visibility_snapshot
  (table_name, record_id, previous_effective_status, expected_slug, expected_child_count, expected_title, expected_url)
SELECT table_name, record_id, 'published', expected_slug, expected_child_count, NULL, NULL
FROM pg_temp.sprint04_expected_parents
UNION ALL
SELECT 'transparency_links', 'ea5eb09e-16ea-e24b-ff6e-08a0f1a79a41'::uuid, 'published', NULL, NULL,
       'Ato de Formalização da Emenda', 'https://example.com/ato-oficial.pdf';

INSERT INTO semear_sprint04_private.function_definition_snapshot (function_oid, signature, function_definition)
SELECT p.oid, p.oid::regprocedure::text, pg_catalog.pg_get_functiondef(p.oid)
FROM pg_catalog.pg_proc p
WHERE p.oid IN (
  to_regprocedure('public.search_all(text,integer)'),
  to_regprocedure('public.get_top_shared_items(integer)'),
  to_regprocedure('public.get_ops_kpis_7d()'),
  to_regprocedure('public.get_ops_kpis_month(integer,integer)')
);

INSERT INTO semear_sprint04_private.policy_definition_snapshot
  (table_name, policy_name, permissive, roles, cmd, qual, with_check)
SELECT p.tablename, p.policyname, p.permissive,
       ARRAY(SELECT r.role_name FROM pg_catalog.unnest(p.roles) AS r(role_name) ORDER BY r.role_name),
       p.cmd, p.qual, p.with_check
FROM pg_catalog.pg_policies p
WHERE p.schemaname='public' AND p.tablename IN (
  'acervo_items','blog_posts','reports','conversations','conversation_comments',
  'acervo_collections','acervo_collection_items','climate_corridors',
  'climate_corridor_links','transparency_links'
);

DO $snapshot_assert$
BEGIN
  IF (SELECT count(*) FROM semear_sprint04_private.editorial_visibility_snapshot) <> 24 THEN
    RAISE EXCEPTION 'sprint04_snapshot_row_count_mismatch';
  END IF;
  IF (SELECT count(*) FROM semear_sprint04_private.parent_visibility_snapshot) <> 7
     OR (SELECT count(*) FROM semear_sprint04_private.function_definition_snapshot) <> 4
     OR (SELECT count(*) FROM semear_sprint04_private.policy_definition_snapshot) <> 22 THEN
    RAISE EXCEPTION 'sprint04_parent_or_rpc_snapshot_count_mismatch';
  END IF;
  IF has_schema_privilege('anon', 'semear_sprint04_private', 'USAGE')
     OR has_schema_privilege('authenticated', 'semear_sprint04_private', 'USAGE')
     OR has_schema_privilege('service_role', 'semear_sprint04_private', 'USAGE') THEN
    RAISE EXCEPTION 'sprint04_snapshot_schema_is_exposed';
  END IF;
  IF has_table_privilege('anon', 'semear_sprint04_private.editorial_visibility_snapshot', 'SELECT')
     OR has_table_privilege('authenticated', 'semear_sprint04_private.editorial_visibility_snapshot', 'SELECT')
     OR has_table_privilege('service_role', 'semear_sprint04_private.editorial_visibility_snapshot', 'SELECT')
     OR has_table_privilege('anon', 'semear_sprint04_private.policy_definition_snapshot', 'SELECT')
     OR has_table_privilege('authenticated', 'semear_sprint04_private.policy_definition_snapshot', 'SELECT')
     OR has_table_privilege('service_role', 'semear_sprint04_private.policy_definition_snapshot', 'SELECT') THEN
    RAISE EXCEPTION 'sprint04_snapshot_table_is_exposed';
  END IF;
END
$snapshot_assert$;

ALTER TABLE public.acervo_collections
  ADD COLUMN editorial_status text NOT NULL DEFAULT 'published'
  CONSTRAINT acervo_collections_editorial_status_check
  CHECK (editorial_status IN ('draft','published','archived'));
ALTER TABLE public.climate_corridors
  ADD COLUMN editorial_status text NOT NULL DEFAULT 'published'
  CONSTRAINT climate_corridors_editorial_status_check
  CHECK (editorial_status IN ('draft','published','archived'));
ALTER TABLE public.transparency_links
  ADD COLUMN editorial_status text NOT NULL DEFAULT 'published'
  CONSTRAINT transparency_links_editorial_status_check
  CHECK (editorial_status IN ('draft','published','archived'));

DO $parent_updates$
DECLARE
  v_parent_changed integer;
BEGIN
  UPDATE public.acervo_collections AS c
  SET editorial_status = 'archived'
  FROM pg_temp.sprint04_expected_parents AS e
  WHERE e.table_name = 'acervo_collections'
    AND c.id = e.record_id
    AND c.slug = e.expected_slug
    AND c.featured = true;
  GET DIAGNOSTICS v_parent_changed = ROW_COUNT;
  IF v_parent_changed <> 3 THEN
    RAISE EXCEPTION 'sprint04_collection_update_count_mismatch';
  END IF;

  UPDATE public.climate_corridors AS c
  SET editorial_status = 'archived'
  FROM pg_temp.sprint04_expected_parents AS e
  WHERE e.table_name = 'climate_corridors'
    AND c.id = e.record_id
    AND c.slug = e.expected_slug
    AND c.featured = true
    AND (c.meta->>'demo') = 'true';
  GET DIAGNOSTICS v_parent_changed = ROW_COUNT;
  IF v_parent_changed <> 3 THEN
    RAISE EXCEPTION 'sprint04_corridor_update_count_mismatch';
  END IF;

  UPDATE public.transparency_links
  SET editorial_status = 'archived'
  WHERE id = 'ea5eb09e-16ea-e24b-ff6e-08a0f1a79a41'::uuid
    AND title = 'Ato de Formalização da Emenda'
    AND url = 'https://example.com/ato-oficial.pdf';
  GET DIAGNOSTICS v_parent_changed = ROW_COUNT;
  IF v_parent_changed <> 1 THEN
    RAISE EXCEPTION 'sprint04_transparency_update_count_mismatch';
  END IF;
END
$parent_updates$;

DO $status_updates$
DECLARE
  v_group record;
  v_changed integer;
BEGIN
  FOR v_group IN
    SELECT table_name, count(*)::integer AS expected_count
    FROM pg_temp.sprint04_expected_status
    GROUP BY table_name
    ORDER BY table_name
  LOOP
    EXECUTE pg_catalog.format(
      'UPDATE public.%I AS t SET status = ''archived''
         FROM pg_temp.sprint04_expected_status AS e
        WHERE e.table_name = %L
          AND t.id = e.record_id
          AND t.slug = e.expected_slug
          AND t.status = e.expected_status',
      v_group.table_name,
      v_group.table_name
    );
    GET DIAGNOSTICS v_changed = ROW_COUNT;
    IF v_changed <> v_group.expected_count THEN
      RAISE EXCEPTION 'sprint04_status_update_count_mismatch:%', v_group.table_name;
    END IF;
  END LOOP;
END
$status_updates$;

-- RESTRICTIVE policies intersect every existing permissive policy. This prevents
-- another USING (true) policy from widening public access via PostgreSQL's OR rule.
CREATE POLICY sprint04_restrict_acervo_items ON public.acervo_items
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.is_admin() OR (status = 'published' AND (publish_at IS NULL OR publish_at <= pg_catalog.statement_timestamp())));

CREATE POLICY sprint04_restrict_blog_posts ON public.blog_posts
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.is_admin() OR (status = 'published' AND (publish_at IS NULL OR publish_at <= pg_catalog.statement_timestamp())));

CREATE POLICY sprint04_restrict_reports ON public.reports
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.is_admin() OR status = 'published');

CREATE POLICY sprint04_restrict_conversations ON public.conversations
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.is_admin() OR status = 'published');

CREATE POLICY sprint04_restrict_conversation_comments ON public.conversation_comments
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      is_hidden = false
      AND moderation_status = 'published'
      AND EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = conversation_comments.conversation_id
          AND c.status = 'published'
      )
    )
  );

CREATE POLICY sprint04_restrict_collections ON public.acervo_collections
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.is_admin() OR editorial_status = 'published');

CREATE POLICY sprint04_restrict_collection_items ON public.acervo_collection_items
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      EXISTS (
        SELECT 1 FROM public.acervo_collections c
        WHERE c.id = acervo_collection_items.collection_id
          AND c.editorial_status = 'published'
      )
      AND EXISTS (
        SELECT 1 FROM public.acervo_items i
        WHERE i.id = acervo_collection_items.item_id
          AND i.status = 'published'
          AND (i.publish_at IS NULL OR i.publish_at <= pg_catalog.statement_timestamp())
      )
    )
  );

CREATE POLICY sprint04_restrict_corridors ON public.climate_corridors
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.is_admin() OR editorial_status = 'published');

CREATE POLICY sprint04_restrict_corridor_links ON public.climate_corridor_links
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (
    public.is_admin()
    OR (
      EXISTS (
        SELECT 1 FROM public.climate_corridors c
        WHERE c.id = climate_corridor_links.corridor_id
          AND c.editorial_status = 'published'
      )
      AND CASE item_kind
        WHEN 'station' THEN true
        WHEN 'acervo' THEN EXISTS (
          SELECT 1 FROM public.acervo_items i
          WHERE i.slug = climate_corridor_links.item_ref
            AND i.status = 'published'
            AND (i.publish_at IS NULL OR i.publish_at <= pg_catalog.statement_timestamp())
        )
        WHEN 'blog' THEN EXISTS (
          SELECT 1 FROM public.blog_posts b
          WHERE b.slug = climate_corridor_links.item_ref
            AND b.status = 'published'
            AND (b.publish_at IS NULL OR b.publish_at <= pg_catalog.statement_timestamp())
        )
        WHEN 'event' THEN EXISTS (
          SELECT 1 FROM public.events e
          WHERE e.id::text = climate_corridor_links.item_ref
            AND e.status IN ('published','completed')
        )
        ELSE false
      END
    )
  );

CREATE POLICY sprint04_restrict_transparency_links ON public.transparency_links
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.is_admin() OR editorial_status = 'published');

-- Keep the public search signature and SECURITY INVOKER so callers remain subject
-- to the same RLS policies as direct reads. Repeat publication predicates as defense
-- in depth. Use current column names after admin refactors.
CREATE OR REPLACE FUNCTION public.search_all(p_q text, p_limit integer DEFAULT 20)
RETURNS TABLE (kind text, title text, slug text, excerpt text, score real, url text)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $search$
BEGIN
  IF p_q IS NULL OR pg_catalog.btrim(p_q) = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH tsq AS (
    SELECT pg_catalog.websearch_to_tsquery('portuguese', p_q) AS q
  )
  SELECT
    'acervo'::text,
    a.title,
    a.slug,
    a.summary,
    pg_catalog.ts_rank(a.search_vec, tsq.q)::real,
    ('/acervo/item/' || a.slug)::text
  FROM public.acervo_items a
  CROSS JOIN tsq
  WHERE a.search_vec @@ tsq.q
    AND (
      (a.status = 'published' AND (a.publish_at IS NULL OR a.publish_at <= pg_catalog.statement_timestamp()))
      OR public.is_admin()
    )
  UNION ALL
  SELECT
    'blog'::text,
    b.title,
    b.slug,
    b.summary,
    pg_catalog.ts_rank(b.search_vec, tsq.q)::real,
    ('/blog/' || b.slug)::text
  FROM public.blog_posts b
  CROSS JOIN tsq
  WHERE b.search_vec @@ tsq.q
    AND (
      (b.status = 'published' AND (b.publish_at IS NULL OR b.publish_at <= pg_catalog.statement_timestamp()))
      OR public.is_admin()
    )
  ORDER BY 5 DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
END;
$search$;

CREATE OR REPLACE FUNCTION public.get_top_shared_items(p_days integer DEFAULT 7)
RETURNS TABLE (kind text, slug text, count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $shares$
  SELECT se.kind, se.slug, pg_catalog.count(*)::bigint
  FROM public.share_events se
  WHERE se.occurred_at >= pg_catalog.now()
    - pg_catalog.make_interval(days => LEAST(GREATEST(COALESCE(p_days, 7), 1), 90))
    AND (
      public.is_admin()
      OR CASE se.kind
        WHEN 'acervo' THEN EXISTS (
        SELECT 1 FROM public.acervo_items a
        WHERE a.slug = se.slug AND a.status = 'published'
          AND (a.publish_at IS NULL OR a.publish_at <= pg_catalog.statement_timestamp())
        )
        WHEN 'blog' THEN EXISTS (
        SELECT 1 FROM public.blog_posts b
        WHERE b.slug = se.slug AND b.status = 'published'
          AND (b.publish_at IS NULL OR b.publish_at <= pg_catalog.statement_timestamp())
        )
        WHEN 'dossies' THEN EXISTS (
          SELECT 1 FROM public.acervo_collections c
          WHERE c.slug = se.slug AND c.editorial_status = 'published'
        )
        WHEN 'corredores' THEN EXISTS (
          SELECT 1 FROM public.climate_corridors c
          WHERE c.slug = se.slug AND c.editorial_status = 'published'
        )
        WHEN 'boletim' THEN EXISTS (
          SELECT 1 FROM public.reports r
          WHERE r.slug = se.slug AND r.status = 'published'
        )
        ELSE false
      END
    )
  GROUP BY se.kind, se.slug
  ORDER BY pg_catalog.count(*) DESC
  LIMIT 5
$shares$;

CREATE OR REPLACE FUNCTION public.get_ops_kpis_7d()
RETURNS TABLE (
  total_measurements bigint,
  inserted_count bigint,
  duplicated_count bigint,
  total_push_alerts bigint,
  published_events_count bigint,
  published_acervo_items_count bigint,
  published_blog_posts_count bigint,
  published_content_items_count bigint,
  scheduled_acervo_items_count bigint,
  scheduled_blog_posts_count bigint,
  scheduled_content_items_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $kpi$
  SELECT
    (SELECT pg_catalog.count(*) FROM public.measurements WHERE ts > pg_catalog.now() - interval '7 days')::bigint,
    (SELECT pg_catalog.count(*) FROM public.ingest_logs WHERE inserted = true AND created_at > pg_catalog.now() - interval '7 days')::bigint,
    (SELECT pg_catalog.count(*) FROM public.ingest_logs WHERE duplicated = true AND created_at > pg_catalog.now() - interval '7 days')::bigint,
    (SELECT pg_catalog.count(*) FROM public.push_events WHERE triggered = true AND ts > pg_catalog.now() - interval '7 days')::bigint,
    (SELECT pg_catalog.count(*) FROM public.events WHERE status = 'published' AND created_at > pg_catalog.now() - interval '7 days')::bigint,
    (SELECT pg_catalog.count(*) FROM public.acervo_items WHERE status = 'published' AND (publish_at IS NULL OR publish_at <= pg_catalog.statement_timestamp()) AND created_at > pg_catalog.now() - interval '7 days')::bigint,
    (SELECT pg_catalog.count(*) FROM public.blog_posts WHERE status = 'published' AND (publish_at IS NULL OR publish_at <= pg_catalog.statement_timestamp()) AND COALESCE(publish_at, published_at, created_at) > pg_catalog.now() - interval '7 days')::bigint,
    (
      (SELECT pg_catalog.count(*) FROM public.acervo_items WHERE status = 'published' AND (publish_at IS NULL OR publish_at <= pg_catalog.statement_timestamp()) AND created_at > pg_catalog.now() - interval '7 days') +
      (SELECT pg_catalog.count(*) FROM public.blog_posts WHERE status = 'published' AND (publish_at IS NULL OR publish_at <= pg_catalog.statement_timestamp()) AND COALESCE(publish_at, published_at, created_at) > pg_catalog.now() - interval '7 days')
    )::bigint,
    (SELECT pg_catalog.count(*) FROM public.acervo_items WHERE status = 'published' AND publish_at > pg_catalog.statement_timestamp())::bigint,
    (SELECT pg_catalog.count(*) FROM public.blog_posts WHERE status = 'published' AND publish_at > pg_catalog.statement_timestamp())::bigint,
    (
      (SELECT pg_catalog.count(*) FROM public.acervo_items WHERE status = 'published' AND publish_at > pg_catalog.statement_timestamp()) +
      (SELECT pg_catalog.count(*) FROM public.blog_posts WHERE status = 'published' AND publish_at > pg_catalog.statement_timestamp())
    )::bigint
$kpi$;

CREATE OR REPLACE FUNCTION public.get_ops_kpis_month(p_year integer, p_month integer)
RETURNS TABLE (
  total_measurements bigint,
  inserted_count bigint,
  duplicated_count bigint,
  total_push_alerts bigint,
  published_events_count bigint,
  published_acervo_items_count bigint,
  published_blog_posts_count bigint,
  published_content_items_count bigint,
  scheduled_acervo_items_count bigint,
  scheduled_blog_posts_count bigint,
  scheduled_content_items_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $month$
  WITH bounds AS (
    SELECT
      pg_catalog.make_date(p_year, p_month, 1)::timestamptz AS month_start,
      (pg_catalog.make_date(p_year, p_month, 1) + interval '1 month')::timestamptz AS month_end
  )
  SELECT
    (SELECT pg_catalog.count(*) FROM public.measurements m, bounds b WHERE m.ts >= b.month_start AND m.ts < b.month_end)::bigint,
    (SELECT pg_catalog.count(*) FROM public.ingest_logs i, bounds b WHERE i.inserted = true AND i.created_at >= b.month_start AND i.created_at < b.month_end)::bigint,
    (SELECT pg_catalog.count(*) FROM public.ingest_logs i, bounds b WHERE i.duplicated = true AND i.created_at >= b.month_start AND i.created_at < b.month_end)::bigint,
    (SELECT pg_catalog.count(*) FROM public.push_events p, bounds b WHERE p.triggered = true AND p.ts >= b.month_start AND p.ts < b.month_end)::bigint,
    (SELECT pg_catalog.count(*) FROM public.events e, bounds b WHERE e.status = 'published' AND e.created_at >= b.month_start AND e.created_at < b.month_end)::bigint,
    (SELECT pg_catalog.count(*) FROM public.acervo_items a, bounds b WHERE a.status = 'published' AND (a.publish_at IS NULL OR a.publish_at <= pg_catalog.statement_timestamp()) AND a.created_at >= b.month_start AND a.created_at < b.month_end)::bigint,
    (SELECT pg_catalog.count(*) FROM public.blog_posts bp, bounds b WHERE bp.status = 'published' AND (bp.publish_at IS NULL OR bp.publish_at <= pg_catalog.statement_timestamp()) AND COALESCE(bp.publish_at, bp.published_at, bp.created_at) >= b.month_start AND COALESCE(bp.publish_at, bp.published_at, bp.created_at) < b.month_end)::bigint,
    (
      (SELECT pg_catalog.count(*) FROM public.acervo_items a, bounds b WHERE a.status = 'published' AND (a.publish_at IS NULL OR a.publish_at <= pg_catalog.statement_timestamp()) AND a.created_at >= b.month_start AND a.created_at < b.month_end) +
      (SELECT pg_catalog.count(*) FROM public.blog_posts bp, bounds b WHERE bp.status = 'published' AND (bp.publish_at IS NULL OR bp.publish_at <= pg_catalog.statement_timestamp()) AND COALESCE(bp.publish_at, bp.published_at, bp.created_at) >= b.month_start AND COALESCE(bp.publish_at, bp.published_at, bp.created_at) < b.month_end)
    )::bigint,
    (SELECT pg_catalog.count(*) FROM public.acervo_items a, bounds b WHERE a.status = 'published' AND a.publish_at > pg_catalog.statement_timestamp() AND a.publish_at >= b.month_start AND a.publish_at < b.month_end)::bigint,
    (SELECT pg_catalog.count(*) FROM public.blog_posts bp, bounds b WHERE bp.status = 'published' AND bp.publish_at > pg_catalog.statement_timestamp() AND bp.publish_at >= b.month_start AND bp.publish_at < b.month_end)::bigint,
    (
      (SELECT pg_catalog.count(*) FROM public.acervo_items a, bounds b WHERE a.status = 'published' AND a.publish_at > pg_catalog.statement_timestamp() AND a.publish_at >= b.month_start AND a.publish_at < b.month_end) +
      (SELECT pg_catalog.count(*) FROM public.blog_posts bp, bounds b WHERE bp.status = 'published' AND bp.publish_at > pg_catalog.statement_timestamp() AND bp.publish_at >= b.month_start AND bp.publish_at < b.month_end)
    )::bigint
$month$;

UPDATE semear_sprint04_private.function_definition_snapshot AS s
SET applied_definition = pg_catalog.pg_get_functiondef(p.oid)
FROM pg_catalog.pg_proc p
WHERE p.oid IN (
  to_regprocedure('public.search_all(text,integer)'),
  to_regprocedure('public.get_top_shared_items(integer)'),
  to_regprocedure('public.get_ops_kpis_7d()'),
  to_regprocedure('public.get_ops_kpis_month(integer,integer)')
)
  AND s.function_oid = p.oid;

DO $rpc_snapshot_postflight$
BEGIN
  IF (SELECT count(*) FROM semear_sprint04_private.function_definition_snapshot
      WHERE applied_definition IS NOT NULL) <> 4 THEN
    RAISE EXCEPTION 'sprint04_rpc_applied_definition_snapshot_mismatch';
  END IF;
END
$rpc_snapshot_postflight$;

DO $postflight$
DECLARE
  v_count integer;
BEGIN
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
    RAISE EXCEPTION 'sprint04_restrictive_policy_postflight_failed';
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
    RAISE EXCEPTION 'sprint04_existing_policy_postflight_mismatch';
  END IF;
  IF (SELECT count(*) FROM public.acervo_items WHERE id IN (SELECT record_id FROM pg_temp.sprint04_expected_status WHERE table_name='acervo_items') AND status='archived') <> 18
     OR (SELECT count(*) FROM public.blog_posts WHERE id IN (SELECT record_id FROM pg_temp.sprint04_expected_status WHERE table_name='blog_posts') AND status='archived') <> 3
     OR (SELECT count(*) FROM public.conversations WHERE id IN (SELECT record_id FROM pg_temp.sprint04_expected_status WHERE table_name='conversations') AND status='archived') <> 2
     OR (SELECT count(*) FROM public.reports WHERE id IN (SELECT record_id FROM pg_temp.sprint04_expected_status WHERE table_name='reports') AND status='archived') <> 1 THEN
    RAISE EXCEPTION 'sprint04_status_postflight_failed';
  END IF;
END
$postflight$;

COMMIT;
