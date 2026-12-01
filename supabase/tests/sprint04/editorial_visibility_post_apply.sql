\set ON_ERROR_STOP on

-- The test-only parent comment is inserted after the candidate is applied so
-- the policy is proven against a newly added child of an archived parent.
INSERT INTO public.conversation_comments (id,conversation_id,name,body,is_hidden,moderation_status)
VALUES ('abab0001-abab-4000-8000-abababababab','efd3772d-283c-40c0-988e-11eb613bff5d','fixture','child of archived demo',false,'published');

-- The row-count baseline must include this deliberate post-migration child.
UPDATE public.sprint04_test_row_counts
SET row_count = (SELECT count(*) FROM public.conversation_comments)
WHERE table_name = 'conversation_comments';
DELETE FROM public.sprint04_test_relation_baseline WHERE table_name = 'conversation_comments';
INSERT INTO public.sprint04_test_relation_baseline
SELECT 'conversation_comments',to_jsonb(c),count(*)::bigint
FROM public.conversation_comments c
GROUP BY to_jsonb(c);

SELECT public.sprint04_test_assert(
  (SELECT count(*)=24 FROM semear_sprint04_private.editorial_visibility_snapshot)
  AND (SELECT count(*)=7 FROM semear_sprint04_private.parent_visibility_snapshot)
  AND (SELECT count(*)=4 FROM semear_sprint04_private.function_definition_snapshot WHERE applied_definition IS NOT NULL),
  'complete private snapshots'
);
SELECT public.sprint04_test_assert(
  (SELECT NOT prosecdef FROM pg_catalog.pg_proc WHERE oid='public.is_admin()'::regprocedure)
  AND (SELECT NOT prosecdef FROM pg_catalog.pg_proc WHERE oid='public.search_all(text,integer)'::regprocedure)
  AND (SELECT prosecdef FROM pg_catalog.pg_proc WHERE oid='public.get_top_shared_items(integer)'::regprocedure)
  AND (SELECT prosecdef FROM pg_catalog.pg_proc WHERE oid='public.get_ops_kpis_7d()'::regprocedure)
  AND (SELECT prosecdef FROM pg_catalog.pg_proc WHERE oid='public.get_ops_kpis_month(integer,integer)'::regprocedure),
  'RPC security modes preserve the verified production baseline'
);
SELECT public.sprint04_test_assert(
  (SELECT count(*)=18 FROM public.acervo_items WHERE status='archived' AND slug LIKE 'demo-acervo-%')
  AND (SELECT count(*)=3 FROM public.blog_posts WHERE status='archived' AND slug LIKE 'demo-blog-%')
  AND (SELECT count(*)=2 FROM public.conversations WHERE status='archived' AND slug LIKE 'roda-de-conversa-%')
  AND (SELECT count(*)=1 FROM public.reports WHERE id='61b2bcba-3491-415c-8b3f-e5cfe374f6cc' AND status='archived')
  AND (SELECT count(*)=3 FROM public.acervo_collections WHERE editorial_status='archived')
  AND (SELECT count(*)=3 FROM public.climate_corridors WHERE editorial_status='archived')
  AND (SELECT count(*)=1 FROM public.transparency_links WHERE editorial_status='archived'),
  'exact 31 fixture records retained and archived'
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
  (SELECT table_name,record_id,row_data - 'status' - 'editorial_status' FROM public.sprint04_test_editorial_baseline
   EXCEPT SELECT table_name,record_id,row_data - 'status' - 'editorial_status' FROM current_editorial)
  UNION ALL
  (SELECT table_name,record_id,row_data - 'status' - 'editorial_status' FROM current_editorial
   EXCEPT SELECT table_name,record_id,row_data - 'status' - 'editorial_status' FROM public.sprint04_test_editorial_baseline)
), 'all original editorial row content is unchanged by apply');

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
), 'relationship, comment, and share-history tuples are unchanged by apply');

-- A second permissive policy must not widen access after the restrictive guard.
CREATE POLICY sprint04_test_rogue_acervo ON public.acervo_items AS PERMISSIVE FOR SELECT TO anon USING (true);
CREATE POLICY sprint04_test_rogue_collection_items ON public.acervo_collection_items AS PERMISSIVE FOR SELECT TO anon USING (true);
CREATE POLICY sprint04_test_rogue_corridor_links ON public.climate_corridor_links AS PERMISSIVE FOR SELECT TO anon USING (true);
CREATE POLICY sprint04_test_rogue_comments ON public.conversation_comments AS PERMISSIVE FOR SELECT TO anon USING (true);
CREATE POLICY sprint04_test_rogue_transparency ON public.transparency_links AS PERMISSIVE FOR SELECT TO anon USING (true);

SET request.jwt.claim.sub = '';
SET ROLE anon;
SELECT public.sprint04_test_assert(public.is_admin()=false, 'anon is not admin');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.acervo_items)=1, 'anon sees legitimate acervo, not archived demo');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.blog_posts)=1, 'anon sees legitimate blog, not archived demo');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.reports)=1, 'anon sees legitimate report, not fixture');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.conversations)=1, 'anon sees legitimate conversation only');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.conversation_comments)=1, 'archived-parent comments remain hidden');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.acervo_collections)=1, 'anon sees only legitimate collection');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.acervo_collection_items)=1, 'collection links honor both parents');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.climate_corridors)=1, 'anon sees only legitimate corridor');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.climate_corridor_links)=1, 'corridor links honor parent and item state');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.transparency_links)=1, 'fake transparency URL hidden');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.search_all('demo',100))=0, 'search RPC does not reveal hidden slugs');
SELECT public.sprint04_test_assert(NOT EXISTS (SELECT 1 FROM public.get_top_shared_items(7) WHERE slug LIKE 'demo-%'), 'share RPC does not reveal hidden slugs');
SELECT public.sprint04_test_assert((SELECT published_acervo_items_count=1 AND published_blog_posts_count=1 AND scheduled_acervo_items_count=0 FROM public.get_ops_kpis_7d()), '7d KPI counts only public content');
SELECT public.sprint04_test_assert((SELECT published_acervo_items_count=1 AND published_blog_posts_count=1 AND scheduled_acervo_items_count=0
  FROM public.get_ops_kpis_month(extract(year FROM now())::integer,extract(month FROM now())::integer)), 'monthly KPI counts only public content');
SELECT public.sprint04_test_assert(has_function_privilege('anon','public.search_all(text,integer)','EXECUTE')
  AND has_function_privilege('anon','public.get_top_shared_items(integer)','EXECUTE'), 'public RPC execution grants preserved');
RESET ROLE;

SET ROLE authenticated;
SET request.jwt.claim.sub = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
SELECT public.sprint04_test_assert(public.is_admin()=false, 'ordinary authenticated user is not admin');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.acervo_items)=1
  AND (SELECT count(*) FROM public.acervo_collection_items)=1
  AND (SELECT count(*) FROM public.climate_corridor_links)=1, 'authenticated public reads remain filtered');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.search_all('demo',100))=0, 'authenticated search RPC does not leak demo slugs');
RESET ROLE;

SET ROLE authenticated;
SET request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SELECT public.sprint04_test_assert(public.is_admin()=true, 'admin identity remains valid');
SELECT public.sprint04_test_assert((SELECT count(*) FROM public.acervo_items)=19
  AND (SELECT count(*) FROM public.blog_posts)=4
  AND (SELECT count(*) FROM public.reports)=2
  AND (SELECT count(*) FROM public.conversations)=3
  AND (SELECT count(*) FROM public.conversation_comments)=2
  AND (SELECT count(*) FROM public.acervo_collections)=4
  AND (SELECT count(*) FROM public.acervo_collection_items)=9
  AND (SELECT count(*) FROM public.climate_corridors)=4
  AND (SELECT count(*) FROM public.climate_corridor_links)=8
  AND (SELECT count(*) FROM public.transparency_links)=2, 'administrator retains access to all exact synthetic rows and links');
SELECT public.sprint04_test_assert((SELECT count(*)>=21 FROM public.search_all('demo',100)), 'administrator search retains privileged editorial access');
SELECT public.sprint04_test_assert(EXISTS (SELECT 1 FROM public.get_top_shared_items(7) WHERE slug='demo-acervo-artigo-1'), 'admin may inspect hidden share slugs');
RESET ROLE;

SET ROLE service_role;
SELECT public.sprint04_test_assert((SELECT count(*)=19 FROM public.acervo_items)
  AND (SELECT count(*)=4 FROM public.blog_posts)
  AND (SELECT count(*)=4 FROM public.acervo_collections)
  AND (SELECT count(*)=4 FROM public.climate_corridors), 'service role retains bypass read for synthetic data');
SELECT public.sprint04_test_assert(NOT has_schema_privilege('service_role','semear_sprint04_private','USAGE'), 'service role cannot read private snapshots');
RESET ROLE;

DROP POLICY sprint04_test_rogue_acervo ON public.acervo_items;
DROP POLICY sprint04_test_rogue_collection_items ON public.acervo_collection_items;
DROP POLICY sprint04_test_rogue_corridor_links ON public.climate_corridor_links;
DROP POLICY sprint04_test_rogue_comments ON public.conversation_comments;
DROP POLICY sprint04_test_rogue_transparency ON public.transparency_links;

-- The migration may add only its ten restrictive policies; prior policies remain exact.
SELECT public.sprint04_test_assert(NOT EXISTS (
  (SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM public.sprint04_test_policy_baseline
   EXCEPT SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_catalog.pg_policies
   WHERE schemaname='public' AND tablename IN ('acervo_items','blog_posts','reports','conversations','conversation_comments','acervo_collections','acervo_collection_items','climate_corridors','climate_corridor_links','transparency_links'))
  UNION ALL
  (SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_catalog.pg_policies
   WHERE schemaname='public' AND tablename IN ('acervo_items','blog_posts','reports','conversations','conversation_comments','acervo_collections','acervo_collection_items','climate_corridors','climate_corridor_links','transparency_links')
     AND policyname NOT LIKE 'sprint04_restrict_%'
   EXCEPT SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM public.sprint04_test_policy_baseline)
), 'existing policies unchanged');
SELECT public.sprint04_test_assert(NOT EXISTS (
  SELECT 1 FROM public.sprint04_test_table_privilege_baseline b
  WHERE b.granted IS DISTINCT FROM has_table_privilege(b.rolname,'public.'||b.table_name,b.privilege_type)
), 'all table grants unchanged');
SELECT public.sprint04_test_assert(NOT EXISTS (
  SELECT 1 FROM public.sprint04_test_row_counts b
  WHERE b.row_count IS DISTINCT FROM CASE b.table_name
    WHEN 'acervo_collection_items' THEN (SELECT count(*) FROM public.acervo_collection_items)
    WHEN 'climate_corridor_links' THEN (SELECT count(*) FROM public.climate_corridor_links)
    WHEN 'conversation_comments' THEN (SELECT count(*) FROM public.conversation_comments)
    WHEN 'share_events' THEN (SELECT count(*) FROM public.share_events)
  END
), 'links and content rows preserved');
