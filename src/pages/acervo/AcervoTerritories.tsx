import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listPublicAcervoTerritories } from "../../lib/api";

type Territories = Awaited<ReturnType<typeof listPublicAcervoTerritories>>;

export function AcervoTerritories({ slug }: { slug: string }) {
  const [result, setResult] = useState<Territories | "unavailable">([]);
  useEffect(() => {
    const controller = new AbortController();
    void listPublicAcervoTerritories(slug, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult(data);
    }, () => {
      if (!controller.signal.aborted) setResult("unavailable");
    });
    return () => controller.abort();
  }, [slug]);

  if (result === "unavailable") return <p role="status" className="mt-6 text-sm text-text-secondary">Vínculos territoriais indisponíveis.</p>;
  if (!result.length) return null;

  return (
    <section aria-labelledby="acervo-territories-heading" className="mt-8 rounded-2xl border border-border-subtle p-4">
      <h2 id="acervo-territories-heading" className="text-lg font-bold text-text-primary">Territórios e dados ambientais</h2>
      <p className="mt-2 text-sm text-text-secondary">Vínculos publicados no acervo. As estações compartilham o mesmo corredor cadastrado.</p>
      <ul className="mt-4 space-y-3">
        {result.map(territory => (
          <li key={territory.id}>
            <h3 className="font-semibold text-text-primary">{territory.title}</h3>
            {territory.stations.length > 0 && (
              <ul>
                {territory.stations.map(station => (
                  <li key={station.id}>
                    <Link className="motion-focus inline-flex min-h-11 items-center text-brand-primary underline"
                      to={"/qualidade-ar/uff?station=" + station.id + "#historico"}>
                      Consultar dados preliminares da estação {station.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-text-secondary">O vínculo territorial não indica que a pesquisa utilizou dados da estação.</p>
    </section>
  );
}
