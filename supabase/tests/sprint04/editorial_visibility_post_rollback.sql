\set ON_ERROR_STOP on

SELECT public.sprint04_test_assert(to_regnamespace('semear_sprint04_private') IS NULL, 'private snapshots removed on rollback');
SELECT public.sprint04_test_assert(NOT EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema='public' AND column_name='editorial_status'
    AND table_name IN ('acervo_collections','climate_corridors','transparency_links')
), 'new editorial columns removed on rollback');
SELECT public.sprint04_test_assert(NOT EXISTS (
  SELECT 1 FROM pg_catalog.pg_policy WHERE polname LIKE 'sprint04_restrict_%'
), 'restrictive policies removed on rollback');
SELECT public.sprint04_test_assert(NOT EXISTS (
  (SELECT function_oid,signature,definition FROM public.sprint04_test_function_baseline
   EXCEPT SELECT p.oid,p.oid::regprocedure::text,pg_catalog.pg_get_functiondef(p.oid)
     FROM pg_catalog.pg_proc p JOIN public.sprint04_test_function_baseline b ON b.function_oid=p.oid)
  UNION ALL
  (SELECT p.oid,p.oid::regprocedure::text,pg_catalog.pg_get_functiondef(p.oid)
     FROM pg_catalog.pg_proc p JOIN public.sprint04_test_function_baseline b ON b.function_oid=p.oid
   EXCEPT SELECT function_oid,signature,definition FROM public.sprint04_test_function_baseline)
), 'all four RPC definitions restored byte-for-byte by catalog definition');
SELECT public.sprint04_test_assert(NOT EXISTS (
  (SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM public.sprint04_test_policy_baseline
   EXCEPT SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_catalog.pg_policies
   WHERE schemaname='public' AND tablename IN ('acervo_items','blog_posts','reports','conversations','conversation_comments','acervo_collections','acervo_collection_items','climate_corridors','climate_corridor_links','transparency_links'))
  UNION ALL
  (SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_catalog.pg_policies
   WHERE schemaname='public' AND tablename IN ('acervo_items','blog_posts','reports','conversations','conversation_comments','acervo_collections','acervo_collection_items','climate_corridors','climate_corridor_links','transparency_links')
   EXCEPT SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM public.sprint04_test_policy_baseline)
), 'existing policies exactly equal their pre-migration definitions');
SELECT public.sprint04_test_assert(NOT EXISTS (
  SELECT 1 FROM public.sprint04_test_table_privilege_baseline b
  WHERE b.granted IS DISTINCT FROM has_table_privilege(b.rolname,'public.'||b.table_name,b.privilege_type)
), 'all table grants exactly equal their pre-migration state');
SELECT public.sprint04_test_assert(NOT EXISTS (
  SELECT 1 FROM public.sprint04_test_row_counts b
  WHERE b.row_count IS DISTINCT FROM CASE b.table_name
    WHEN 'acervo_collection_items' THEN (SELECT count(*) FROM public.acervo_collection_items)
    WHEN 'climate_corridor_links' THEN (SELECT count(*) FROM public.climate_corridor_links)
    WHEN 'conversation_comments' THEN (SELECT count(*) FROM public.conversation_comments)
    WHEN 'share_events' THEN (SELECT count(*) FROM public.share_events)
  END
), 'all relationship and history row counts restored exactly');
SELECT public.sprint04_test_assert(
  (SELECT count(*)=18 FROM public.acervo_items WHERE id IN (
    'f8e9108a-f982-451f-bf56-f9218642de68','149f7398-a16f-4690-b1fc-97b65d911fda',
    '8b54868c-aaa8-4c75-a118-d190214a836f','2738455e-2f44-4e09-bfa7-330d0ce937bc',
    '441eaa35-d598-4be6-a06a-2ecf75065090','900a6295-6e45-4566-9736-498103fa4f1d',
    'e8650b5b-01e7-4d08-927f-bc49fadf582c','999e5a6f-7003-4f6a-9e9a-d2d1233bd81c',
    'f3e3279c-90ed-45a7-8d6e-7bb9d47d524b','cc1edc98-3dc6-4dce-8cce-e6a415fb37c0',
    'f515d781-baf6-4293-8a58-9bec54dcd8aa','cda5e179-3115-44ba-9011-a27a88cc4c3a',
    '6a37268f-e733-4b38-8099-a25c7ae13e63','93048a8f-7580-4127-a6dc-4446f50bf5ca',
    '23fc7c5b-c235-4ae4-b5ca-3f81df48b980','a4e89fe6-e69b-4ec1-9452-19b8d0ebc50e',
    '8bcf84d9-1060-454e-a769-8ce805bc7278','89b927d9-e4c6-48c3-bc5f-0111559a0463'
  ) AND status='published')
  AND (SELECT count(*)=3 FROM public.blog_posts WHERE slug LIKE 'demo-blog-%' AND status='published')
  AND (SELECT count(*)=2 FROM public.conversations WHERE slug LIKE 'roda-de-conversa-%' AND status='published')
  AND (SELECT count(*)=1 FROM public.reports WHERE id='61b2bcba-3491-415c-8b3f-e5cfe374f6cc' AND status='published'),
  'all 24 editorial statuses restored to exact prior value'
);
SELECT public.sprint04_test_assert(
  EXISTS (SELECT 1 FROM public.acervo_collections WHERE id='7f51fd7d-dd67-4aa8-af61-0a24ac21e4ff')
  AND EXISTS (SELECT 1 FROM public.climate_corridors WHERE id='9cfdf313-086d-4a7c-ba64-eca79e52c1a7')
  AND EXISTS (SELECT 1 FROM public.transparency_links WHERE id='ea5eb09e-16ea-e24b-ff6e-08a0f1a79a41'),
  'all seven parent rows preserved'
);

WITH current_editorial AS (
  SELECT 'acervo_items'::text AS table_name,id AS record_id,to_jsonb(t) AS row_data FROM public.acervo_items t
  UNION ALL SELECT 'blog_posts',id,to_jsonb(t) FROM public.blog_posts t
  UNION ALL SELECT 'reports',id,to_jsonb(t) FROM public.reports t
  UNION ALL SELECT 'conversations',id,to_jsonb(t) FROM public.conversations t
  UNION ALL SELECT 'acervo_collections',id,to_jsonb(t) FROM public.acervo_collections t
  UNION ALL SELECT 'climate_corridors',id,to_jsonb(t) FROM public.climate_corridors t
  UNION ALL SELECT 'transparency_links',id,to_jsonb(t) FROM public.transparency_links t
)
SELECT public.sprint04_test_assert(NOT EXISTS (
  (SELECT table_name,record_id,row_data FROM public.sprint04_test_editorial_baseline
   EXCEPT SELECT table_name,record_id,row_data FROM current_editorial)
  UNION ALL
  (SELECT table_name,record_id,row_data FROM current_editorial
   EXCEPT SELECT table_name,record_id,row_data FROM public.sprint04_test_editorial_baseline)
), 'all editorial rows exactly restored after rollback');

WITH current_relations AS (
  SELECT table_name,row_data,count(*)::bigint AS occurrences
  FROM (
    SELECT 'acervo_collection_items'::text AS table_name,to_jsonb(t) AS row_data FROM public.acervo_collection_items t
    UNION ALL SELECT 'climate_corridor_links',to_jsonb(t) FROM public.climate_corridor_links t
    UNION ALL SELECT 'conversation_comments',to_jsonb(t) FROM public.conversation_comments t
    UNION ALL SELECT 'share_events',to_jsonb(t) FROM public.share_events t
  ) rows GROUP BY table_name,row_data
)
SELECT public.sprint04_test_assert(NOT EXISTS (
  (SELECT table_name,row_data,occurrences FROM public.sprint04_test_relation_baseline
   EXCEPT SELECT table_name,row_data,occurrences FROM current_relations)
  UNION ALL
  (SELECT table_name,row_data,occurrences FROM current_relations
   EXCEPT SELECT table_name,row_data,occurrences FROM public.sprint04_test_relation_baseline)
), 'relationship, comment, and share-history tuples exactly restored after rollback');

SET request.jwt.claim.sub = '';
SET ROLE anon;
SELECT public.sprint04_test_assert((SELECT count(*)=19 FROM public.acervo_items)
  AND (SELECT count(*)=4 FROM public.blog_posts)
  AND (SELECT count(*)=4 FROM public.acervo_collections)
  AND (SELECT count(*)=4 FROM public.climate_corridors)
  AND (SELECT count(*)=2 FROM public.transparency_links), 'pre-migration public rows visible again after rollback');
SELECT public.sprint04_test_assert((SELECT count(*)=2 FROM public.conversation_comments), 'parent comments visible again after restoring published parent');
RESET ROLE;
