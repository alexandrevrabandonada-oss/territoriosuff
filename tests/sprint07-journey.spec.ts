
import { test, expect } from "@playwright/test";
const origin = new URL(process.env.SEMEAR_TEST_SUPABASE_ORIGIN ?? "https://sprint06-supabase.invalid").origin;
const article = { id:"00000000-0000-4000-8000-000000000101",type:"artigo_cientifico",slug:"respirar-na-cidade",title:"Respirar na cidade",status:"published",publish_at:null,published_at:"2024-01-01T00:00:00Z",authors:"João",source_name:"Revista",tags:["Prevenção"],doi:"10.1234/ar",year:2024 };
const monthly = { id:"2026-06",month_key:"2026-06",month_label:"Junho de 2026",status:"published",published_at:"2026-07-01T00:00:00Z",public_version_confirmed:true,activities_review_confirmed:true,privacy_review_confirmed:true,measurement_kind:"individual_listenings",territorial_coverage_state:"reported",individual_listenings_count:5,actions_count:1 };

test.skip(!process.env.SEMEAR_TEST_SUPABASE_ORIGIN, 'Requires an isolated release preview with its Supabase origin set.');

for(const width of [360,390,1440]) test("jornada pública consolidada " + width, async ({page,context,baseURL})=>{
  await page.setViewportSize({width,height:900});
  const errors:string[]=[];
  const unsafe:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  await context.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.origin===baseURL)return route.continue();
    if(u.origin!==origin) return route.abort();
    if(route.request().method()!=="GET"){ unsafe.push(u.pathname); return route.abort(); }
    if(u.pathname.endsWith("/acervo_items")){
      if(u.searchParams.get("slug")==="eq.oculto")return route.fulfill({json:{...article,status:"archived",title:"ARQUIVO-OCULTO"}});
      if(u.searchParams.has("slug"))return route.fulfill({json:article});
      return route.fulfill({json:[article]});
    }
    if(u.pathname.endsWith("/transparency_live_reports"))return route.fulfill({json:[monthly,{...monthly,month_key:"2026-07",month_label:"RASCUNHO-OCULTO",status:"draft"}]});
    return route.fulfill({json:[]});
  });
  await page.goto("/");
  await expect(page.locator("#root")).toHaveAttribute("data-prerendered-path","/");
  await expect(page.getByRole('heading', { name: 'Acompanhe o ar da sua cidade', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Projeto UFF SEMEAR', level: 2 })).toBeVisible();
  await page.locator('main a[href="/dados"]').first().click();
  await expect(page.getByRole("heading",{name:/O ar do território, observado por três estações/i})).toBeVisible();
  for(const [path,heading] of [["/mapa","Mapa das três estações"],["/acervo","Curadoria de conteúdo para ciência aberta e memória pública."]] as const){
    await page.goto(path);
    await expect(page.getByRole("heading",{name:heading})).toBeVisible();
  }
  await page.locator('a[href="/acervo/artigos"]').first().click();
  await expect(page.getByText("1 de 1 publicações")).toBeVisible();
  await page.getByRole("link",{name:article.title}).click();
  await expect(page.getByRole("heading",{name:article.title})).toBeVisible();
  await page.goto("/acervo/item/oculto");
  await expect(page.getByText(/Item não encontrado/)).toBeVisible();
  await expect(page.getByText(/ARQUIVO-OCULTO/)).toHaveCount(0);
  await page.goto("/transparencia");
  await expect(page.getByRole("heading",{name:"Leitura consolidada de Junho de 2026"})).toBeVisible();
  await expect(page.getByText("RASCUNHO-OCULTO")).toHaveCount(0);
  await expect(page.locator('a[href^="https://conveniar.somosfec.org.br/"]')).toBeVisible();
  await page.goto("/relatorios");
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href","https://www.semearsf.org/relatorios");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect(errors).toEqual([]);
  expect(unsafe).toEqual([]);
});
