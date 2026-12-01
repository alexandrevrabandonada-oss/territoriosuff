\set ON_ERROR_STOP on
SELECT public.sprint04_test_assert(to_regnamespace('semear_sprint04_private') IS NULL, 'failed migration made no persistent snapshot schema');
SELECT public.sprint04_test_assert(NOT EXISTS (
  SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND column_name='editorial_status'
    AND table_name IN ('acervo_collections','climate_corridors','transparency_links')
), 'failed migration made no editorial columns');
SELECT public.sprint04_test_assert(NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polname LIKE 'sprint04_restrict_%'), 'failed migration made no restrictive policies');
SELECT public.sprint04_test_assert(NOT EXISTS (
  SELECT 1 FROM public.sprint04_test_function_baseline b
  WHERE pg_catalog.pg_get_functiondef(b.function_oid) IS DISTINCT FROM b.definition
), 'failed migration changed no function');
SELECT public.sprint04_test_assert((SELECT count(*)=1 FROM public.acervo_items
  WHERE id='f8e9108a-f982-451f-bf56-f9218642de68' AND status='draft')
  AND (SELECT count(*)=17 FROM public.acervo_items WHERE slug LIKE 'demo-acervo-%' AND status='published')
  AND (SELECT count(*)=3 FROM public.blog_posts WHERE slug LIKE 'demo-blog-%' AND status='published'),
  'failed migration preserved the intentionally drifted input and all other rows');
