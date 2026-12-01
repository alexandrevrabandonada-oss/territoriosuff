-- Entirely synthetic schema and data for the Sprint 04 PostgreSQL 17 test.
\set ON_ERROR_STOP on

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text
LANGUAGE sql STABLE
AS $$ SELECT current_setting('request.jwt.claim.role', true) $$;

CREATE TABLE public.admin_users (id uuid PRIMARY KEY);
INSERT INTO public.admin_users VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_users_select_admin ON public.admin_users
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = id);
GRANT SELECT ON public.admin_users TO anon, authenticated, service_role;
CREATE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE id = auth.uid()) $$;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

CREATE TABLE public.acervo_items (
  id uuid PRIMARY KEY, slug text UNIQUE NOT NULL, title text NOT NULL, summary text,
  type text NOT NULL DEFAULT 'outro', status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft','scheduled','published','archived')),
  publish_at timestamptz, published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  search_vec tsvector GENERATED ALWAYS AS (to_tsvector('portuguese', coalesce(title,'') || ' ' || coalesce(summary,''))) STORED
);
CREATE TABLE public.blog_posts (
  id uuid PRIMARY KEY, slug text UNIQUE NOT NULL, title text NOT NULL, summary text,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  publish_at timestamptz, published_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  search_vec tsvector GENERATED ALWAYS AS (to_tsvector('portuguese', coalesce(title,'') || ' ' || coalesce(summary,''))) STORED
);
CREATE TABLE public.reports (
  id uuid PRIMARY KEY, slug text UNIQUE NOT NULL, title text NOT NULL, summary text,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  pdf_url text, pdf_asset_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.conversations (
  id uuid PRIMARY KEY, slug text UNIQUE NOT NULL, title text NOT NULL,
  status text NOT NULL DEFAULT 'published', meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.conversation_comments (
  id uuid PRIMARY KEY, conversation_id uuid NOT NULL REFERENCES public.conversations(id),
  name text NOT NULL, body text NOT NULL, is_hidden boolean NOT NULL DEFAULT false,
  moderation_status text NOT NULL DEFAULT 'published', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.acervo_collections (
  id uuid PRIMARY KEY, slug text UNIQUE NOT NULL, title text NOT NULL,
  featured boolean NOT NULL DEFAULT false, meta jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE public.acervo_collection_items (
  collection_id uuid NOT NULL REFERENCES public.acervo_collections(id),
  item_id uuid NOT NULL REFERENCES public.acervo_items(id), position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id,item_id)
);
CREATE TABLE public.climate_corridors (
  id uuid PRIMARY KEY, slug text UNIQUE NOT NULL, title text NOT NULL,
  featured boolean NOT NULL DEFAULT false, meta jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE public.climate_corridor_links (
  corridor_id uuid NOT NULL REFERENCES public.climate_corridors(id), item_kind text NOT NULL,
  item_ref text NOT NULL, position integer NOT NULL DEFAULT 0,
  PRIMARY KEY (corridor_id,item_kind,item_ref)
);
CREATE TABLE public.transparency_links (
  id uuid PRIMARY KEY, title text NOT NULL, url text NOT NULL, kind text NOT NULL DEFAULT 'portal'
);
CREATE TABLE public.events (
  id uuid PRIMARY KEY, title text NOT NULL, description text,
  start_at timestamptz NOT NULL, end_at timestamptz, location text,
  capacity integer, status text NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.share_events (kind text NOT NULL, slug text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.measurements (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ts timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.ingest_logs (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, inserted boolean NOT NULL DEFAULT false, duplicated boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.push_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, triggered boolean NOT NULL DEFAULT false, ts timestamptz NOT NULL DEFAULT now());

ALTER TABLE public.acervo_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acervo_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acervo_collection_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.climate_corridors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.climate_corridor_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transparency_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY acervo_items_admin_all ON public.acervo_items FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY acervo_items_select_public ON public.acervo_items FOR SELECT TO anon,authenticated USING (((status = 'published'::text) AND ((publish_at IS NULL) OR (publish_at <= now()))) OR is_admin());
CREATE POLICY blog_posts_admin_all ON public.blog_posts FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY blog_posts_select_public ON public.blog_posts FOR SELECT TO anon,authenticated USING (((status = 'published'::text) AND ((publish_at IS NULL) OR (publish_at <= now()))) OR is_admin());
CREATE POLICY reports_select_public ON public.reports FOR SELECT TO anon,authenticated USING ((status = 'published'::text) OR (SELECT is_admin() AS is_admin));
CREATE POLICY reports_admin_insert ON public.reports FOR INSERT TO authenticated WITH CHECK (is_admin());
CREATE POLICY reports_admin_update ON public.reports FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY reports_admin_delete ON public.reports FOR DELETE TO authenticated USING (is_admin());
CREATE POLICY reports_write_service_role ON public.reports FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY conversations_select_public ON public.conversations FOR SELECT TO anon,authenticated USING ((status = 'published'::text) OR is_admin());
CREATE POLICY conversations_admin_insert ON public.conversations FOR INSERT TO authenticated WITH CHECK (is_admin());
CREATE POLICY conversations_admin_update ON public.conversations FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
CREATE POLICY conversations_admin_delete ON public.conversations FOR DELETE TO authenticated USING (is_admin());
CREATE POLICY "Público pode ver comentários publicados" ON public.conversation_comments FOR SELECT TO anon,authenticated USING (is_hidden=false AND moderation_status='published');
CREATE POLICY "Visualização pública de comentários" ON public.conversation_comments AS PERMISSIVE FOR SELECT TO PUBLIC USING (is_hidden=false AND moderation_status='published');
CREATE POLICY "Service role acesso total" ON public.conversation_comments FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');
CREATE POLICY conversation_comments_admin_all ON public.conversation_comments FOR ALL TO authenticated USING ((SELECT is_admin() AS is_admin)) WITH CHECK ((SELECT is_admin() AS is_admin));
CREATE POLICY "Public read collections" ON public.acervo_collections FOR SELECT USING (true);
CREATE POLICY "Public read collection items" ON public.acervo_collection_items FOR SELECT USING (true);
CREATE POLICY "Público pode ver corredores climáticos" ON public.climate_corridors FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY "Público pode ver links de corredores climáticos" ON public.climate_corridor_links FOR SELECT TO anon,authenticated USING (true);
CREATE POLICY transparency_links_select_public ON public.transparency_links FOR SELECT TO anon,authenticated USING (true);

GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT ON public.acervo_items,public.blog_posts,public.reports,public.conversations,
  public.conversation_comments,public.acervo_collections,public.acervo_collection_items,
  public.climate_corridors,public.climate_corridor_links,public.transparency_links TO anon,authenticated;
GRANT SELECT ON public.events TO anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT,INSERT ON public.conversation_comments TO anon,authenticated;

INSERT INTO public.acervo_items (id,slug,title,summary,status,meta) VALUES
('f8e9108a-f982-451f-bf56-f9218642de68','demo-acervo-artigo-1','demo acervo artigo 1','fixture','published','{"demo":true}'),
('149f7398-a16f-4690-b1fc-97b65d911fda','demo-acervo-artigo-2','demo acervo artigo 2','fixture','published','{"demo":true}'),
('8b54868c-aaa8-4c75-a118-d190214a836f','demo-acervo-artigo-3','demo acervo artigo 3','fixture','published','{"demo":true}'),
('2738455e-2f44-4e09-bfa7-330d0ce937bc','demo-acervo-artigo-4','demo acervo artigo 4','fixture','published','{"demo":true}'),
('441eaa35-d598-4be6-a06a-2ecf75065090','demo-acervo-artigo-5','demo acervo artigo 5','fixture','published','{"demo":true}'),
('900a6295-6e45-4566-9736-498103fa4f1d','demo-acervo-artigo-6','demo acervo artigo 6','fixture','published','{"demo":true}'),
('e8650b5b-01e7-4d08-927f-bc49fadf582c','demo-acervo-artigo-7','demo acervo artigo 7','fixture','published','{"demo":true}'),
('999e5a6f-7003-4f6a-9e9a-d2d1233bd81c','demo-acervo-artigo-8','demo acervo artigo 8','fixture','published','{"demo":true}'),
('f3e3279c-90ed-45a7-8d6e-7bb9d47d524b','demo-acervo-news-1','demo acervo news 1','fixture','published','{"demo":true}'),
('cc1edc98-3dc6-4dce-8cce-e6a415fb37c0','demo-acervo-news-2','demo acervo news 2','fixture','published','{"demo":true}'),
('f515d781-baf6-4293-8a58-9bec54dcd8aa','demo-acervo-news-3','demo acervo news 3','fixture','published','{"demo":true}'),
('cda5e179-3115-44ba-9011-a27a88cc4c3a','demo-acervo-news-4','demo acervo news 4','fixture','published','{"demo":true}'),
('6a37268f-e733-4b38-8099-a25c7ae13e63','demo-acervo-news-5','demo acervo news 5','fixture','published','{"demo":true}'),
('93048a8f-7580-4127-a6dc-4446f50bf5ca','demo-acervo-news-6','demo acervo news 6','fixture','published','{"demo":true}'),
('23fc7c5b-c235-4ae4-b5ca-3f81df48b980','demo-acervo-news-7','demo acervo news 7','fixture','published','{"demo":true}'),
('a4e89fe6-e69b-4ec1-9452-19b8d0ebc50e','demo-acervo-video-1','demo acervo video 1','fixture','published','{"demo":true}'),
('8bcf84d9-1060-454e-a769-8ce805bc7278','demo-acervo-video-2','demo acervo video 2','fixture','published','{"demo":true}'),
('89b927d9-e4c6-48c3-bc5f-0111559a0463','demo-acervo-video-3','demo acervo video 3','fixture','published','{"demo":true}'),
('aaaaaaaa-bbbb-4aaa-8bbb-aaaaaaaaaaaa','legit-acervo-publicado','conteudo legitimo','conteudo publico','published','{"demo":false}');

INSERT INTO public.blog_posts (id,slug,title,summary,status) VALUES
('c8a5ee69-8fde-4e3e-9050-d530d34347be','demo-blog-analise-dados-setembro','demo blog analise','fixture','published'),
('377c76dc-43c7-4016-b268-f1c4c8d64cba','demo-blog-entrevista-lideranca-comunitaria','demo blog entrevista','fixture','published'),
('e67f85b4-2469-4cd8-916d-afb1dd374824','demo-blog-tutorial-instalacao','demo blog tutorial','fixture','published'),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','legit-blog-publicado','conteudo legitimo','conteudo publico','published');

INSERT INTO public.conversations (id,slug,title,status,meta) VALUES
('efd3772d-283c-40c0-988e-11eb613bff5d','roda-de-conversa-caju-2024','fixture conversa caju','published','{"demo":true}'),
('a8ad63a3-d6b6-440d-894a-7d94cb44b4bd','roda-de-conversa-volta-redonda-2024','fixture conversa vr','published','{"demo":true}'),
('cccccccc-cccc-4ccc-8ccc-cccccccccccc','legit-conversa-publicada','conversa legitima','published','{"demo":false}');

INSERT INTO public.reports (id,slug,title,status,pdf_url,pdf_asset_id) VALUES
('61b2bcba-3491-415c-8b3f-e5cfe374f6cc','admin-fixture-relatorio-teste','fixture relatorio','published',NULL,NULL),
('dddddddd-dddd-4ddd-8ddd-dddddddddddd','legit-relatorio-publicado','relatorio legitimo','published',NULL,NULL);

INSERT INTO public.acervo_collections (id,slug,title,featured) VALUES
('7f51fd7d-dd67-4aa8-af61-0a24ac21e4ff','demo-dossie-justica-climatica','fixture colecao 1',true),
('d70d2df5-b966-45ad-b97f-5df3b54623ab','demo-dossie-memoria-industrial-vr','fixture colecao 2',true),
('bd8b21d1-d002-42e6-8e11-38d89dc8c8cc','demo-dossie-tecnologias-monitoramento','fixture colecao 3',true),
('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','legit-colecao-publicada','colecao legitima',true);
INSERT INTO public.acervo_collection_items (collection_id,item_id,position) VALUES
('7f51fd7d-dd67-4aa8-af61-0a24ac21e4ff','f8e9108a-f982-451f-bf56-f9218642de68',0),
('7f51fd7d-dd67-4aa8-af61-0a24ac21e4ff','149f7398-a16f-4690-b1fc-97b65d911fda',1),
('7f51fd7d-dd67-4aa8-af61-0a24ac21e4ff','8b54868c-aaa8-4c75-a118-d190214a836f',2),
('7f51fd7d-dd67-4aa8-af61-0a24ac21e4ff','2738455e-2f44-4e09-bfa7-330d0ce937bc',3),
('d70d2df5-b966-45ad-b97f-5df3b54623ab','441eaa35-d598-4be6-a06a-2ecf75065090',0),
('d70d2df5-b966-45ad-b97f-5df3b54623ab','900a6295-6e45-4566-9736-498103fa4f1d',1),
('d70d2df5-b966-45ad-b97f-5df3b54623ab','e8650b5b-01e7-4d08-927f-bc49fadf582c',2),
('bd8b21d1-d002-42e6-8e11-38d89dc8c8cc','999e5a6f-7003-4f6a-9e9a-d2d1233bd81c',0),
('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','aaaaaaaa-bbbb-4aaa-8bbb-aaaaaaaaaaaa',0);

INSERT INTO public.climate_corridors (id,slug,title,featured,meta) VALUES
('9cfdf313-086d-4a7c-ba64-eca79e52c1a7','caminho-do-caju','fixture corredor 1',true,'{"demo":true}'),
('55784a38-9cc9-46d9-9111-20058006ce30','corredor-av-brasil','fixture corredor 2',true,'{"demo":true}'),
('269e843a-d0fb-421b-9373-6793b781b3a3','eixo-vila-santa-cecilia','fixture corredor 3',true,'{"demo":true}'),
('ffffffff-ffff-4fff-8fff-ffffffffffff','legit-corredor-publicado','corredor legitimo',true,'{"demo":false}');
INSERT INTO public.events (id,title,start_at,status)
VALUES ('abababab-abab-4aba-8aba-abababababab','evento fixture',now(),'published');
INSERT INTO public.climate_corridor_links (corridor_id,item_kind,item_ref,position) VALUES
('9cfdf313-086d-4a7c-ba64-eca79e52c1a7','station','UFF',0),
('9cfdf313-086d-4a7c-ba64-eca79e52c1a7','acervo','demo-acervo-artigo-1',1),
('9cfdf313-086d-4a7c-ba64-eca79e52c1a7','blog','demo-blog-analise-dados-setembro',2),
('55784a38-9cc9-46d9-9111-20058006ce30','station','IFRJ',0),
('269e843a-d0fb-421b-9373-6793b781b3a3','station','CRIAAD',0),
('269e843a-d0fb-421b-9373-6793b781b3a3','event','abababab-abab-4aba-8aba-abababababab',1),
('269e843a-d0fb-421b-9373-6793b781b3a3','blog','demo-blog-tutorial-instalacao',2),
('ffffffff-ffff-4fff-8fff-ffffffffffff','station','UFF',0);

INSERT INTO public.transparency_links (id,title,url) VALUES
('ea5eb09e-16ea-e24b-ff6e-08a0f1a79a41','Ato de Formalização da Emenda','https://example.com/ato-oficial.pdf'),
('ababcdcd-abcd-4abc-8abc-abcdabcdabcd','Documento institucional legitimo','https://example.org/institucional.pdf');
INSERT INTO public.conversation_comments (id,conversation_id,name,body,is_hidden,moderation_status) VALUES
('abab0000-abab-4000-8000-abababababab','cccccccc-cccc-4ccc-8ccc-cccccccccccc','fixture','comentario legitimo',false,'published');
INSERT INTO public.share_events (kind,slug) VALUES
('acervo','demo-acervo-artigo-1'),('acervo','demo-acervo-artigo-1'),('blog','demo-blog-analise-dados-setembro'),
('acervo','legit-acervo-publicado'),('acervo','legit-acervo-publicado'),('blog','legit-blog-publicado');
INSERT INTO public.measurements DEFAULT VALUES;
INSERT INTO public.ingest_logs (inserted,duplicated) VALUES (true,false);
INSERT INTO public.push_events (triggered) VALUES (true);

-- Exact synthetic row snapshots prove editorial content and relationship tuples
-- survive apply/rollback; only status/editorial_status may differ during apply.
CREATE TABLE public.sprint04_test_editorial_baseline (
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  row_data jsonb NOT NULL,
  PRIMARY KEY (table_name, record_id)
);
INSERT INTO public.sprint04_test_editorial_baseline
SELECT 'acervo_items',id,to_jsonb(t) FROM public.acervo_items t
UNION ALL SELECT 'blog_posts',id,to_jsonb(t) FROM public.blog_posts t
UNION ALL SELECT 'reports',id,to_jsonb(t) FROM public.reports t
UNION ALL SELECT 'conversations',id,to_jsonb(t) FROM public.conversations t
UNION ALL SELECT 'acervo_collections',id,to_jsonb(t) FROM public.acervo_collections t
UNION ALL SELECT 'climate_corridors',id,to_jsonb(t) FROM public.climate_corridors t
UNION ALL SELECT 'transparency_links',id,to_jsonb(t) FROM public.transparency_links t;

CREATE TABLE public.sprint04_test_relation_baseline AS
SELECT table_name,row_data,count(*)::bigint AS occurrences
FROM (
  SELECT 'acervo_collection_items'::text AS table_name,to_jsonb(t) AS row_data FROM public.acervo_collection_items t
  UNION ALL SELECT 'climate_corridor_links',to_jsonb(t) FROM public.climate_corridor_links t
  UNION ALL SELECT 'conversation_comments',to_jsonb(t) FROM public.conversation_comments t
  UNION ALL SELECT 'share_events',to_jsonb(t) FROM public.share_events t
) rows
GROUP BY table_name,row_data;

CREATE FUNCTION public.search_all(p_q text,p_limit integer DEFAULT 20)
RETURNS TABLE(kind text,title text,slug text,excerpt text,score real,url text)
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$ BEGIN
  IF p_q IS NULL THEN RETURN; END IF;
  RETURN QUERY WITH tsq AS (SELECT pg_catalog.websearch_to_tsquery('portuguese',p_q) AS q)
    SELECT 'acervo'::text,a.title,a.slug,a.summary,ts_rank(a.search_vec,tsq.q)::real,('/acervo/item/'||a.slug)::text
      FROM public.acervo_items a CROSS JOIN tsq WHERE a.search_vec @@ tsq.q
    UNION ALL
    SELECT 'blog'::text,b.title,b.slug,b.summary,ts_rank(b.search_vec,tsq.q)::real,('/blog/'||b.slug)::text
      FROM public.blog_posts b CROSS JOIN tsq WHERE b.search_vec @@ tsq.q
    ORDER BY 5 DESC LIMIT p_limit;
END $$;
CREATE FUNCTION public.get_top_shared_items(p_days integer DEFAULT 7)
RETURNS TABLE(kind text,slug text,count bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public
AS $$ BEGIN RETURN QUERY SELECT se.kind,se.slug,pg_catalog.count(*)::bigint
  FROM public.share_events se WHERE se.occurred_at>=now()-(p_days||' days')::interval
  GROUP BY se.kind,se.slug ORDER BY pg_catalog.count(*) DESC LIMIT 5; END $$;
CREATE FUNCTION public.get_ops_kpis_7d()
RETURNS TABLE(total_measurements bigint,inserted_count bigint,duplicated_count bigint,total_push_alerts bigint,
  published_events_count bigint,published_acervo_items_count bigint,published_blog_posts_count bigint,
  published_content_items_count bigint,scheduled_acervo_items_count bigint,scheduled_blog_posts_count bigint,scheduled_content_items_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT (SELECT count(*) FROM public.measurements)::bigint,(SELECT count(*) FROM public.ingest_logs WHERE inserted)::bigint,
  (SELECT count(*) FROM public.ingest_logs WHERE duplicated)::bigint,(SELECT count(*) FROM public.push_events WHERE triggered)::bigint,
  (SELECT count(*) FROM public.events WHERE status='published')::bigint,(SELECT count(*) FROM public.acervo_items)::bigint,
  (SELECT count(*) FROM public.blog_posts)::bigint,(SELECT count(*) FROM public.acervo_items)::bigint+(SELECT count(*) FROM public.blog_posts)::bigint,
  0::bigint,0::bigint,0::bigint $$;
CREATE FUNCTION public.get_ops_kpis_month(p_year integer,p_month integer)
RETURNS TABLE(total_measurements bigint,inserted_count bigint,duplicated_count bigint,total_push_alerts bigint,
  published_events_count bigint,published_acervo_items_count bigint,published_blog_posts_count bigint,
  published_content_items_count bigint,scheduled_acervo_items_count bigint,scheduled_blog_posts_count bigint,scheduled_content_items_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public
AS $$ SELECT (SELECT count(*) FROM public.measurements)::bigint,(SELECT count(*) FROM public.ingest_logs WHERE inserted)::bigint,
  (SELECT count(*) FROM public.ingest_logs WHERE duplicated)::bigint,(SELECT count(*) FROM public.push_events WHERE triggered)::bigint,
  (SELECT count(*) FROM public.events WHERE status='published')::bigint,(SELECT count(*) FROM public.acervo_items)::bigint,
  (SELECT count(*) FROM public.blog_posts)::bigint,(SELECT count(*) FROM public.acervo_items)::bigint+(SELECT count(*) FROM public.blog_posts)::bigint,
  0::bigint,0::bigint,0::bigint $$;
GRANT EXECUTE ON FUNCTION public.search_all(text,integer),public.get_top_shared_items(integer),
  public.get_ops_kpis_7d(),public.get_ops_kpis_month(integer,integer) TO anon,authenticated,service_role;

CREATE TABLE public.sprint04_test_function_baseline AS
SELECT p.oid AS function_oid,p.oid::regprocedure::text AS signature,pg_get_functiondef(p.oid) AS definition
FROM pg_proc p WHERE p.oid IN (
  'public.search_all(text,integer)'::regprocedure,'public.get_top_shared_items(integer)'::regprocedure,
  'public.get_ops_kpis_7d()'::regprocedure,'public.get_ops_kpis_month(integer,integer)'::regprocedure
);
CREATE TABLE public.sprint04_test_policy_baseline AS
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname='public' AND tablename IN (
  'acervo_items','blog_posts','reports','conversations','conversation_comments','acervo_collections',
  'acervo_collection_items','climate_corridors','climate_corridor_links','transparency_links'
);
CREATE TABLE public.sprint04_test_table_privilege_baseline AS
SELECT r.rolname, t.table_name, p.privilege_type, has_table_privilege(r.rolname,'public.'||t.table_name,p.privilege_type) AS granted
FROM (VALUES ('anon'),('authenticated'),('service_role')) AS r(rolname)
CROSS JOIN (VALUES ('acervo_items'),('blog_posts'),('reports'),('conversations'),('conversation_comments'),
  ('acervo_collections'),('acervo_collection_items'),('climate_corridors'),('climate_corridor_links'),('transparency_links')) AS t(table_name)
CROSS JOIN (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE')) AS p(privilege_type);
CREATE TABLE public.sprint04_test_row_counts AS
SELECT 'acervo_collection_items'::text AS table_name,count(*)::bigint AS row_count FROM public.acervo_collection_items
UNION ALL SELECT 'climate_corridor_links',count(*) FROM public.climate_corridor_links
UNION ALL SELECT 'conversation_comments',count(*) FROM public.conversation_comments
UNION ALL SELECT 'share_events',count(*) FROM public.share_events;

CREATE FUNCTION public.sprint04_test_assert(ok boolean,message text) RETURNS void
LANGUAGE plpgsql AS $$ BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSERTION_FAILED:%',message; END IF; END $$;
GRANT EXECUTE ON FUNCTION public.sprint04_test_assert(boolean,text) TO anon,authenticated,service_role;
