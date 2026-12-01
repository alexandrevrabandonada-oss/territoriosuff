import { classifyReference } from "../../lib/acervoDiscovery";

export function AcervoReference({ value }: { value: string | null }) {
  const reference = classifyReference(value);
  if (reference.kind === "missing") return <>DOI não informado</>;
  if (reference.kind === "other") return <>Referência informada: {reference.value}</>;
  return (
    <>
      DOI: <a className="motion-focus underline underline-offset-2" href={reference.url} rel="noopener noreferrer" target="_blank">{reference.value}</a>
    </>
  );
}
