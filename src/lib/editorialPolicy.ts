/**
 * Contrato editorial unificado da SEMEAR 4.0.
 * Distingue inequivocamente rascunho interno, prévia pública autorizada,
 * estudo revisado, publicação definitiva e estudo corrigido ou retratado.
 *
 * Regra absoluta: nunca promover automaticamente para `published_definitive`
 * e nunca incluir `internal_draft` em exportações ou JSONs públicos.
 */

export type EditorialStatus =
  | "internal_draft"
  | "public_preview_authorized"
  | "peer_reviewed"
  | "published_definitive"
  | "corrected_or_retracted";

export interface EditorialStatusDescriptor {
  status: EditorialStatus;
  labelPt: string;
  publicExportAllowed: boolean;
  bannerText: string;
}

export const EDITORIAL_POLICY_REGISTRY: Record<EditorialStatus, EditorialStatusDescriptor> = {
  internal_draft: {
    status: "internal_draft",
    labelPt: "Rascunho interno (não publicável)",
    publicExportAllowed: false,
    bannerText: "Documento de trabalho interno. Proibida a exportação ou publicação em JSON/HTML públicos.",
  },
  public_preview_authorized: {
    status: "public_preview_authorized",
    labelPt: "Prévia pública explicitamente autorizada (aguardando revisão)",
    publicExportAllowed: true,
    bannerText: "Prévia pública autorizada para transparência metodológica. Não constitui publicação científica definitiva nem parecer revisado por pares.",
  },
  peer_reviewed: {
    status: "peer_reviewed",
    labelPt: "Estudo revisado (aguardando homologação editorial)",
    publicExportAllowed: true,
    bannerText: "Estudo submetido a revisão científica interna; aguardando homologação editorial final.",
  },
  published_definitive: {
    status: "published_definitive",
    labelPt: "Publicação definitiva",
    publicExportAllowed: true,
    bannerText: "Publicação científica definitiva homologada pela coordenação do Portal SEMEAR.",
  },
  corrected_or_retracted: {
    status: "corrected_or_retracted",
    labelPt: "Estudo corrigido ou retratado",
    publicExportAllowed: true,
    bannerText: "Este estudo sofreu correção substancial ou retratação formal; consulte a nota de revisão.",
  },
};

export function isPubliclyExportableStatus(status: EditorialStatus): boolean {
  return EDITORIAL_POLICY_REGISTRY[status]?.publicExportAllowed === true;
}

export function getEditorialDescriptor(status: EditorialStatus): EditorialStatusDescriptor {
  return EDITORIAL_POLICY_REGISTRY[status];
}

export function filterPubliclyExportableItems<T extends { editorialStatus: EditorialStatus }>(
  items: readonly T[]
): T[] {
  return items.filter((item) => isPubliclyExportableStatus(item.editorialStatus));
}
