import { Suspense, lazy, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

const SocioenvironmentalWorkbench = lazy(() =>
  import("../components/science/SocioenvironmentalWorkbench").then((m) => ({ default: m.SocioenvironmentalWorkbench }))
);

import { SurfaceCard } from "../components/BrandSystem";
import { PortalHero, PortalPageShell, PortalSectionHeader } from "../components/portal";
import { usePageMetadata } from "../hooks/usePageMetadata";
import {
  buildClaimTraceability,
  compareEvidenceSeries,
  coverageFraction,
  exportDraftAsMarkdown,
  exportDraftForReview,
  importDraftFromJson,
  INVESTIGATION_STORAGE_KEY,
  isSafeHttpUrl,
  MAX_IMPORT_BYTES,
  parseDraftStore,
  parsePublicSourceStatus,
  summarizeDraftGaps,
  triageDraft,
  validateEvidence,
  verifySourceBytes,
  type EvidencePolarity,
  type EvidenceSourceQuality,
  type InvestigationClaim,
  type InvestigationDraft,
  type InvestigationEvidence,
  type PublicSourceStatusSnapshot,
  type StatementEpistemicKind,
  type TimestampBasis,
} from "../lib/investigativeDossier";

const QUALITY_LABELS: Record<EvidenceSourceQuality, string> = {
  high: "Alta (estação/censo validado)",
  moderate: "Moderada (com lacunas declaradas)",
  limited: "Limitada (janela curta ou indireta)",
  unverified: "Não avaliada nesta sessão",
};

interface EvidenceFormState {
  polarity: EvidencePolarity;
  statement: string;
  sourceId: string;
  sourceUrl: string;
  sourceSha256: string;
  sourceQuality: EvidenceSourceQuality;
  sourceQualityNote: string;
  variable: string;
  unit: string;
  method: string;
  timestampBasis: TimestampBasis;
  samplingIntervalMinutes: string;
  periodStart: string;
  periodEnd: string;
  observedCount: string;
  denominator: string;
  denominatorDefinition: string;
}

const emptyEvidenceForm: EvidenceFormState = {
  polarity: "context",
  statement: "",
  sourceId: "",
  sourceUrl: "",
  sourceSha256: "",
  sourceQuality: "unverified",
  sourceQualityNote: "",
  variable: "",
  unit: "",
  method: "",
  timestampBasis: "unknown",
  samplingIntervalMinutes: "60",
  periodStart: "",
  periodEnd: "",
  observedCount: "",
  denominator: "",
  denominatorDefinition: "",
};

function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createDraft(): InvestigationDraft {
  const now = new Date().toISOString();
  return { schemaVersion: 1, id: createId(), title: "", question: "", hypothesis: "", createdAt: now, updatedAt: now, status: "draft", evidence: [] };
}

function updateDraft(draft: InvestigationDraft, update: Partial<InvestigationDraft>): InvestigationDraft {
  return { ...draft, ...update, updatedAt: new Date().toISOString() };
}

export function ScientificInvestigationPage() {
  usePageMetadata({
    title: "Caderno de investigação científica | SEMEAR",
    description: "Organize perguntas, evidências, proveniência e limitações em rascunhos locais de investigação.",
  });

  const [drafts, setDrafts] = useState<InvestigationDraft[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [storageMessage, setStorageMessage] = useState("Carregando rascunhos locais…");
  const [form, setForm] = useState<EvidenceFormState>(emptyEvidenceForm);
  const [evidenceMessage, setEvidenceMessage] = useState("");
  const [hashMessages, setHashMessages] = useState<Record<string, string>>({});
  const [exportVisible, setExportVisible] = useState(false);
  const [markdownVisible, setMarkdownVisible] = useState(false);
  const [jsonExportMessage, setJsonExportMessage] = useState("");
  const [markdownExportMessage, setMarkdownExportMessage] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const [sourceStatus, setSourceStatus] = useState<PublicSourceStatusSnapshot | null>(null);
  const [sourceStatusNote, setSourceStatusNote] = useState("Carregando referência pública de fontes…");
  const [evidenceFilter, setEvidenceFilter] = useState<"all" | EvidencePolarity | "unverified">("all");
  const [claimKind, setClaimKind] = useState<StatementEpistemicKind>("fact");
  const [claimText, setClaimText] = useState("");
  const [claimUncertainty, setClaimUncertainty] = useState("");
  const [claimAlternativeExplanations, setClaimAlternativeExplanations] = useState("");
  const [claimEvidenceIds, setClaimEvidenceIds] = useState<string[]>([]);
  const [claimMessage, setClaimMessage] = useState("");
  const current = drafts.find((draft) => draft.id === selectedId) ?? null;
  const triage = useMemo(() => current ? triageDraft(current) : null, [current]);
  const gaps = useMemo(() => current ? summarizeDraftGaps(current) : null, [current]);
  const claimRows = useMemo(() => current ? buildClaimTraceability(current) : [], [current]);
  const filteredEvidence = useMemo(() => {
    if (!current) return [];
    if (evidenceFilter === "all") return current.evidence;
    if (evidenceFilter === "unverified") return current.evidence.filter((e) => !e.sourceHashVerifiedAt);
    return current.evidence.filter((e) => e.polarity === evidenceFilter);
  }, [current, evidenceFilter]);
  const comparison = useMemo(() => current ? compareEvidenceSeries(current.evidence) : null, [current]);
  const exportText = useMemo(() => current ? exportDraftForReview(current) : "", [current]);
  const markdownText = useMemo(() => current ? exportDraftAsMarkdown(current) : "", [current]);

  useEffect(() => {
    try {
      const saved = parseDraftStore(window.localStorage.getItem(INVESTIGATION_STORAGE_KEY));
      setDrafts(saved);
      setSelectedId(saved[0]?.id ?? "");
      setStorageMessage(saved.length ? `${saved.length} rascunho(s) local(is) carregado(s).` : "Nenhum rascunho local salvo neste navegador.");
    } catch {
      setStorageMessage("O armazenamento local deste navegador está indisponível.");
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(INVESTIGATION_STORAGE_KEY, JSON.stringify(drafts));
      setStorageMessage("Rascunhos guardados somente neste navegador.");
    } catch {
      setStorageMessage("Não foi possível guardar neste navegador. Exporte uma cópia local antes de sair.");
    }
  }, [drafts, storageReady]);

  useEffect(() => {
    let active = true;
    fetch("/data/scientific/source-status.json")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (!active) return;
        const parsed = parsePublicSourceStatus(data);
        if (!parsed) {
          setSourceStatusNote("O extrato operacional público não pôde ser validado neste momento.");
          return;
        }
        setSourceStatus(parsed);
        setSourceStatusNote(`${parsed.sources.length} fonte(s) pública(s) catalogada(s) no extrato operacional sanitizado.`);
      })
      .catch(() => {
        if (active) setSourceStatusNote("Extrato operacional público indisponível offline ou nesta sessão.");
      });
    return () => { active = false; };
  }, []);

  function updateCurrent(update: Partial<InvestigationDraft>) {
    if (!current) return;
    setDrafts((existing) => existing.map((draft) => draft.id === current.id ? updateDraft(draft, update) : draft));
  }

  function addDraft() {
    const draft = createDraft();
    setDrafts((existing) => [draft, ...existing]);
    setSelectedId(draft.id);
    setEvidenceMessage("");
    setExportVisible(false);
  }

  function deleteCurrent() {
    if (!current || !window.confirm("Excluir este rascunho local? Esta ação não pode ser desfeita.")) return;
    const remaining = drafts.filter((draft) => draft.id !== current.id);
    setDrafts(remaining);
    setSelectedId(remaining[0]?.id ?? "");
  }

  async function copyText(text: string, targetId: string, label: string, setMsg: (msg: string) => void) {
    try {
      await navigator.clipboard.writeText(text);
      setMsg(`${label} copiado para a área de transferência deste dispositivo.`);
    } catch {
      const output = document.getElementById(targetId) as HTMLTextAreaElement | null;
      output?.focus();
      output?.select();
      setMsg(`Não foi possível acessar a área de transferência. O ${label} está selecionado; copie com o teclado.`);
    }
  }

  function clearAllLocalDrafts() {
    if (drafts.length === 0) return;
    if (!window.confirm("Apagar todos os rascunhos locais salvos neste navegador? Esta ação não pode ser desfeita.")) return;
    try {
      window.localStorage.removeItem(INVESTIGATION_STORAGE_KEY);
    } catch {
      // Ignore storage errors when clearing
    }
    setDrafts([]);
    setSelectedId("");
    setExportVisible(false);
    setMarkdownVisible(false);
    setStorageMessage("Todos os rascunhos locais foram removidos deste navegador.");
  }

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setImportMessage("O arquivo JSON excede o limite máximo seguro de 512 KB.");
      return;
    }
    try {
      const text = await file.text();
      const result = importDraftFromJson(text);
      if (!result.ok) {
        setImportMessage(result.error);
        return;
      }
      const uniqueId = drafts.some((d) => d.id === result.draft.id) ? createId() : result.draft.id;
      const imported: InvestigationDraft = { ...result.draft, id: uniqueId };
      setDrafts((existing) => [imported, ...existing]);
      setSelectedId(imported.id);
      setExportVisible(false);
      setMarkdownVisible(false);
      setImportMessage([
        `Rascunho “${imported.title || "Sem título"}” importado com ${imported.evidence.length} ficha(s).`,
        ...result.warnings,
      ].join(" "));
    } catch {
      setImportMessage("Não foi possível ler o arquivo JSON selecionado.");
    }
  }

  function submitEvidence(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current) return;
    const denominator = form.denominator.trim() === "" ? null : Number(form.denominator);
    const evidence: InvestigationEvidence = {
      id: createId(),
      polarity: form.polarity,
      statement: form.statement.trim(),
      sourceId: form.sourceId.trim(),
      sourceUrl: form.sourceUrl.trim(),
      sourceSha256: form.sourceSha256.trim(),
      sourceHashVerifiedAt: null,
      sourceQuality: form.sourceQuality,
      ...(form.sourceQualityNote.trim() ? { sourceQualityNote: form.sourceQualityNote.trim().slice(0, 300) } : {}),
      variable: form.variable.trim(),
      unit: form.unit.trim(),
      method: form.method.trim(),
      timestampBasis: form.timestampBasis,
      samplingIntervalMinutes: Number(form.samplingIntervalMinutes),
      periodStart: form.periodStart,
      periodEnd: form.periodEnd,
      observedCount: Number(form.observedCount),
      denominator,
      denominatorDefinition: form.denominatorDefinition.trim(),
    };
    const issues = validateEvidence(evidence, { requireVerifiedHash: false });
    if (issues.length) {
      setEvidenceMessage(issues.join(" "));
      return;
    }
    updateCurrent({ evidence: [...current.evidence, evidence] });
    setForm(emptyEvidenceForm);
    setEvidenceMessage("Ficha adicionada. O arquivo-fonte ainda precisa ter seu hash verificado para contar como proveniência conferida.");
  }

  async function verifyEvidenceFile(evidenceId: string, file: File | undefined) {
    if (!current || !file) return;
    const item = current.evidence.find((evidence) => evidence.id === evidenceId);
    if (!item) return;
    try {
      const bytes = await file.arrayBuffer();
      const matches = await verifySourceBytes(bytes, item.sourceSha256);
      const message = matches
        ? `O SHA-256 declarado coincide com os bytes selecionados de “${file.name}”. Isso não autentica a origem do arquivo nem sua validade científica; o arquivo não foi salvo nem enviado.`
        : `O SHA-256 de “${file.name}” não corresponde ao valor informado. A ficha permanece pendente.`;
      setHashMessages((existing) => ({ ...existing, [evidenceId]: message }));
      if (matches) {
        updateCurrent({ evidence: current.evidence.map((evidence) => evidence.id === evidenceId
          ? { ...evidence, sourceHashVerifiedAt: new Date().toISOString() }
          : evidence) });
      }
    } catch {
      setHashMessages((existing) => ({ ...existing, [evidenceId]: "Não foi possível ler o arquivo no navegador; a ficha permanece pendente." }));
    }
  }

  function removeEvidence(evidenceId: string) {
    if (!current) return;
    const nextEvidence = current.evidence.filter((item) => item.id !== evidenceId);
    const nextClaims = (current.claims ?? []).map((claim) => ({
      ...claim,
      evidenceIds: claim.evidenceIds.filter((id) => id !== evidenceId),
    }));
    updateCurrent({ evidence: nextEvidence, claims: nextClaims });
  }

  function submitClaim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current) return;
    const text = claimText.trim();
    if (!text) {
      setClaimMessage("Descreva o fato observado, hipótese ou interpretação antes de registrar.");
      return;
    }
    const newClaim: InvestigationClaim = {
      id: createId(),
      kind: claimKind,
      text: text.slice(0, 600),
      evidenceIds: claimEvidenceIds.filter((id) => current.evidence.some((e) => e.id === id)),
      uncertainty: claimUncertainty.trim().slice(0, 400),
      ...(claimAlternativeExplanations.trim() ? { alternativeExplanations: claimAlternativeExplanations.trim().slice(0, 500) } : {}),
    };
    updateCurrent({ claims: [...(current.claims ?? []), newClaim] });
    setClaimText("");
    setClaimUncertainty("");
    setClaimAlternativeExplanations("");
    setClaimEvidenceIds([]);
    setClaimMessage("Registro epistêmico adicionado à matriz de rastreabilidade local.");
  }

  function removeClaim(claimId: string) {
    if (!current) return;
    updateCurrent({ claims: (current.claims ?? []).filter((c) => c.id !== claimId) });
  }

  return (
    <PortalPageShell>
      <PortalHero
        tone="lab"
        badge={<span className="badge-metodologia">Ferramenta local de pesquisa</span>}
        title="Caderno de investigação"
        subtitle="Organize perguntas, fontes, hashes, contraevidências e limites de comparação. O caderno não produz conclusões científicas nem envia dados ao servidor."
        actions={<Link to="/qualidade-ar/inea" className="min-h-11 rounded-full border border-current px-4 py-2 font-semibold underline underline-offset-2">Voltar ao Radar</Link>}
      />

      <SurfaceCard className="space-y-4 p-5" aria-labelledby="privacy-title">
        <h2 id="privacy-title" className="text-xl font-bold text-text-primary">Privacidade, isolamento local e escopo</h2>
        <p className="text-base leading-relaxed text-text-secondary">Esta rota opera exclusivamente no armazenamento local deste navegador: não há consulta de dados, escrita em API, Supabase ou publicação. Sem autenticação de servidor, a marcação <code>noindex</code> impede indexação por buscadores, mas não constitui controle de acesso — em computadores compartilhados, outros usuários do mesmo perfil de navegador podem ler os rascunhos salvos localmente. Não insira dados pessoais nem documentos restritos.</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" aria-live="polite" className="text-sm font-medium text-text-primary">{storageMessage}</p>
          {drafts.length > 0 && (
            <button
              type="button"
              onClick={clearAllLocalDrafts}
              className="min-h-11 rounded-lg border border-red-800 px-3 py-2 text-sm font-semibold text-red-900 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Limpar todos os rascunhos deste navegador
            </button>
          )}
        </div>
      </SurfaceCard>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(15rem,0.8fr)_minmax(0,2fr)]">
        <SurfaceCard role="region" aria-label="Investigações locais" className="min-w-0 space-y-4 p-5">
          <PortalSectionHeader eyebrow="Área local" title="Investigações" subtitle="Rascunhos deste navegador; nenhum item é automaticamente aprovado." />
          <button type="button" onClick={addDraft} className="min-h-11 w-full rounded-lg bg-brand-primary px-4 py-2 font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Criar investigação</button>
          {drafts.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-base">Ainda não há investigações locais. Crie um rascunho para começar.</p> : (
            <ul className="space-y-2" aria-label="Rascunhos de investigação">
              {drafts.map((draft) => <li key={draft.id}>
                <button type="button" aria-pressed={draft.id === selectedId} onClick={() => setSelectedId(draft.id)} className="min-h-11 w-full rounded-lg border p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:border-brand-primary aria-pressed:bg-brand-primary-soft">
                  <span className="block break-words font-semibold">{draft.title || "Nova investigação sem título"}</span>
                  <span className="block text-sm">{draft.evidence.length} evidência(s) · rascunho</span>
                </button>
              </li>)}
            </ul>
          )}
          <details className="rounded-lg border border-slate-300 p-3">
            <summary className="min-h-11 cursor-pointer py-1 font-semibold underline">Importar rascunho JSON local</summary>
            <div className="mt-3 space-y-2">
              <label className="grid gap-1 text-sm font-semibold" htmlFor="draft-json-import">Arquivo JSON de rascunho
                <input id="draft-json-import" type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void handleImportFile(file); }} className="min-h-11 max-w-full rounded border border-slate-500 p-2 text-sm font-normal" />
              </label>
              <p className="text-xs leading-relaxed text-slate-700">Rascunhos importados sempre entram como rascunho local e exigem nova comparação dos hashes.</p>
              {importMessage && <p role="status" aria-live="polite" className="text-sm font-medium text-slate-900">{importMessage}</p>}
            </div>
          </details>
        </SurfaceCard>

        {current ? <div className="min-w-0 space-y-6">
          <SurfaceCard role="region" aria-label="Detalhes da investigação" className="space-y-5 p-5">
            <PortalSectionHeader eyebrow="Pergunta e contexto" title="Delimite a investigação" subtitle="Uma hipótese organiza a busca, mas não é um resultado." />
            <div className="grid gap-4">
              <label className="grid gap-1 font-semibold" htmlFor="draft-title">Título
                <input id="draft-title" value={current.title} onChange={(event) => updateCurrent({ title: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal text-slate-950" maxLength={160} />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="draft-question">Pergunta investigável
                <textarea id="draft-question" value={current.question} onChange={(event) => updateCurrent({ question: event.target.value })} className="min-h-24 rounded-md border border-slate-500 px-3 py-2 font-normal text-slate-950" maxLength={1200} />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="draft-hypothesis">Hipótese de trabalho (opcional)
                <textarea id="draft-hypothesis" value={current.hypothesis} onChange={(event) => updateCurrent({ hypothesis: event.target.value })} className="min-h-20 rounded-md border border-slate-500 px-3 py-2 font-normal text-slate-950" maxLength={1200} />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="draft-synthesis">Síntese transparente e limitações (opcional)
                <textarea id="draft-synthesis" value={current.synthesisNote ?? ""} onChange={(event) => updateCurrent({ synthesisNote: event.target.value })} placeholder="Resuma o que os dados realmente permitem afirmar, contradições abertas e explicações alternativas antes da revisão humana." className="min-h-20 rounded-md border border-slate-500 px-3 py-2 font-normal text-slate-950" maxLength={1500} />
              </label>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => { setExportVisible((visible) => !visible); setJsonExportMessage(""); }} aria-expanded={exportVisible} aria-controls="draft-json-export" className="min-h-11 rounded-lg border border-slate-600 px-4 py-2 font-semibold underline underline-offset-2">{exportVisible ? "Ocultar JSON exportado" : "Exportar rascunho JSON"}</button>
              <button type="button" onClick={() => { setMarkdownVisible((visible) => !visible); setMarkdownExportMessage(""); }} aria-expanded={markdownVisible} aria-controls="draft-markdown-export" className="min-h-11 rounded-lg border border-slate-600 px-4 py-2 font-semibold underline underline-offset-2">{markdownVisible ? "Ocultar Markdown" : "Exportar Markdown"}</button>
              <button type="button" onClick={deleteCurrent} className="min-h-11 rounded-lg border border-red-800 px-4 py-2 font-semibold text-red-900 underline underline-offset-2">Excluir rascunho</button>
            </div>
            {exportVisible && <div className="space-y-3 rounded-lg border border-slate-400 p-4">
              <p className="text-sm leading-relaxed">Copie o conteúdo abaixo para salvar uma cópia fora do navegador. O arquivo não é baixado nem enviado automaticamente.</p>
              <label className="grid gap-2 font-semibold" htmlFor="draft-json-export">JSON do rascunho
                <textarea id="draft-json-export" readOnly value={exportText} rows={14} className="min-h-64 min-w-0 rounded-md border border-slate-500 p-3 font-mono text-sm font-normal" />
              </label>
              <button type="button" onClick={() => void copyText(exportText, "draft-json-export", "JSON", setJsonExportMessage)} className="min-h-11 rounded-lg border border-slate-600 px-4 py-2 font-semibold underline underline-offset-2">Copiar JSON</button>
              <p role="status" aria-live="polite" className="text-sm font-medium">{jsonExportMessage}</p>
            </div>}
            {markdownVisible && <div className="space-y-3 rounded-lg border border-slate-400 p-4">
              <p className="text-sm leading-relaxed">Síntese em Markdown para revisão humana local. Permanece sem autorização de publicação.</p>
              <label className="grid gap-2 font-semibold" htmlFor="draft-markdown-export">Markdown do rascunho
                <textarea id="draft-markdown-export" readOnly value={markdownText} rows={12} className="min-h-56 min-w-0 rounded-md border border-slate-500 p-3 font-mono text-sm font-normal" />
              </label>
              <button type="button" onClick={() => void copyText(markdownText, "draft-markdown-export", "Markdown", setMarkdownExportMessage)} className="min-h-11 rounded-lg border border-slate-600 px-4 py-2 font-semibold underline underline-offset-2">Copiar Markdown</button>
              <p role="status" aria-live="polite" className="text-sm font-medium">{markdownExportMessage}</p>
            </div>}
          </SurfaceCard>

          <SurfaceCard role="region" aria-label="Lista de verificação da investigação" className="space-y-5 p-5">
            <PortalSectionHeader eyebrow="Revisão, não aprovação" title="Lista de verificação" subtitle="O fluxo aponta o próximo passo documental. Não calcula risco, causalidade ou nota científica." />
            <ol className="space-y-3">
              {triage?.criteria.map((criterion) => <li key={criterion.id} className="rounded-lg border p-3">
                <p className="font-bold">{criterion.complete ? "Concluído:" : "Pendente:"} {criterion.label}</p>
                <p className="mt-1 text-sm leading-relaxed">{criterion.detail}</p>
              </li>)}
            </ol>
            <p className="rounded-lg bg-slate-100 p-3 text-base"><strong>Próximo passo:</strong> {triage?.nextAction}. {triage?.readyForHumanReview ? "O rascunho pode ser encaminhado para revisão humana independente; isso não autoriza publicação." : "A lista não transforma lacunas em evidência favorável ou desfavorável."}</p>
            {gaps && <p className="text-sm text-slate-700">Resumo estrutural local: {gaps.supportsCount} favorável(is), {gaps.challengesCount} contraevidência(s), {gaps.contextCount} contexto(s), {gaps.verifiedHashCount} hash(es) conferido(s) nesta sessão, {gaps.missingDenominatorCount} sem denominador, {gaps.contradictedClaimsCount} afirmação(ões) com contradição explícita e {gaps.unsupportedClaimsCount} sem evidência.</p>}
          </SurfaceCard>

          <SurfaceCard role="region" aria-label="Evidências da investigação" className="space-y-5 p-5">
            <PortalSectionHeader eyebrow="Proveniência" title="Evidências e contraevidências" subtitle="Registre metadados e uma descrição curta. Zero, ausência de valor e denominador desconhecido são estados diferentes." />
            {current.evidence.length > 0 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar fichas de evidência">
                {(
                  [
                    ["all", `Todas (${current.evidence.length})`],
                    ["supports", "Favoráveis"],
                    ["challenges", "Contraevidências"],
                    ["context", "Contexto"],
                    ["unverified", "Hash pendente"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={evidenceFilter === key}
                    onClick={() => setEvidenceFilter(key)}
                    className={`min-h-11 rounded-lg border px-3 py-1.5 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${evidenceFilter === key ? "border-brand-primary bg-brand-primary text-white" : "border-slate-400 bg-white text-slate-900"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {current.evidence.length === 0 ? <p className="rounded-lg border border-dashed p-4">Nenhuma evidência adicionada.</p> : filteredEvidence.length === 0 ? <p className="rounded-lg border border-dashed p-4">Nenhuma ficha corresponde ao filtro selecionado.</p> : <ul className="space-y-4">
              {filteredEvidence.map((item) => {
                const fraction = coverageFraction(item);
                const validation = validateEvidence(item);
                return <li key={item.id} className="min-w-0 space-y-3 rounded-xl border border-slate-400 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold">{item.polarity === "supports" ? "Relacionada à hipótese" : item.polarity === "challenges" ? "Contraevidência" : "Contexto"}</p>
                      <p className="mt-1 break-words">{item.statement}</p>
                    </div>
                    <button type="button" onClick={() => removeEvidence(item.id)} className="min-h-11 rounded border px-3 py-2 underline">Remover ficha</button>
                  </div>
                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    <div><dt className="font-bold">Fonte</dt><dd className="break-all">{isSafeHttpUrl(item.sourceUrl) ? <a className="underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{item.sourceId}</a> : <span>{item.sourceId} (URL bloqueada por política de segurança)</span>}</dd></div>
                    <div><dt className="font-bold">SHA-256 informado</dt><dd className="break-all font-mono">{item.sourceSha256}</dd></div>
                    <div><dt className="font-bold">Série</dt><dd>{item.variable} · {item.unit} · {item.method}</dd></div>
                    <div><dt className="font-bold">Qualidade metodológica declarada</dt><dd>{QUALITY_LABELS[item.sourceQuality ?? "unverified"]}{item.sourceQualityNote ? ` — ${item.sourceQualityNote}` : ""}</dd></div>
                    <div><dt className="font-bold">Tempo</dt><dd>{item.periodStart} a {item.periodEnd}; {item.samplingIntervalMinutes} min; base {item.timestampBasis}</dd></div>
                    <div><dt className="font-bold">Contagem e denominador</dt><dd>{item.observedCount} observação(ões) · {item.denominator === null ? `denominador ausente: ${item.denominatorDefinition}` : `${item.denominator} (${item.denominatorDefinition}), cobertura ${fraction === null ? "não calculável" : `${(fraction * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}`}</dd></div>
                  </dl>
                  <label className="grid gap-2 text-sm font-semibold" htmlFor={`source-file-${item.id}`}>Conferir hash com arquivo local
                    <input id={`source-file-${item.id}`} type="file" onChange={(event) => void verifyEvidenceFile(item.id, event.target.files?.[0])} className="min-h-11 max-w-full rounded border p-2" />
                  </label>
                  <p role="status" aria-live="polite" className="text-sm font-medium">{hashMessages[item.id] ?? (item.sourceHashVerifiedAt ? `Hash comparado com os bytes do arquivo selecionado às ${item.sourceHashVerifiedAt}; a origem não foi autenticada.` : "Hash apenas declarado; ainda não comparado com os bytes nesta sessão.")}</p>
                  {validation.length > 0 && <details>
                    <summary className="min-h-11 cursor-pointer py-2 font-semibold underline">Pendências desta ficha ({validation.length})</summary>
                    <ul className="list-disc space-y-1 pl-5">{validation.map((issue) => <li key={issue}>{issue}</li>)}</ul>
                  </details>}
                </li>;
              })}
            </ul>}
            {current.evidence.length >= 2 && <div className="rounded-lg border bg-slate-50 p-4" aria-live="polite">
              <h3 className="font-bold">Comparabilidade metodológica</h3>
              {comparison?.comparable ? <p className="mt-2">Metadados compatíveis e período comum de {comparison.overlap?.start} a {comparison.overlap?.end}. A compatibilidade não estabelece associação, causalidade ou validade científica.</p> : <><p className="mt-2 font-semibold">Não comparar estas séries como equivalentes.</p><ul className="mt-2 list-disc space-y-1 pl-5">{comparison?.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></>}
            </div>}
          </SurfaceCard>

          <SurfaceCard role="region" aria-label="Afirmações, hipóteses e rastreabilidade" className="space-y-5 p-5">
            <PortalSectionHeader
              eyebrow="Separação epistêmica"
              title="Fatos, hipóteses e interpretações"
              subtitle="Distinga explicitamente o que foi observado nos dados, o que é hipótese de trabalho e o que é interpretação com incertezas."
            />
            {claimRows.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-sm">Nenhum registro epistêmico vinculado ainda. Adicione abaixo para rastrear lacunas entre afirmações e evidências.</p>
            ) : (
              <ul className="space-y-3">
                {claimRows.map((row) => {
                  const kindLabel = row.claim.kind === "fact" ? "Fato observado" : row.claim.kind === "hypothesis" ? "Hipótese" : "Interpretação / limitação";
                  return (
                    <li key={row.claim.id} className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex rounded-full border border-slate-600 bg-white px-2.5 py-0.5 text-xs font-bold text-slate-950">{kindLabel}</span>
                          {row.hasContradiction && (
                            <span className="inline-flex rounded-full border border-red-400 bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-950">Contradição explícita</span>
                          )}
                          {row.unsupported && (
                            <span className="inline-flex rounded-full border border-amber-400 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-950">Sem evidência vinculada</span>
                          )}
                        </div>
                        <button type="button" onClick={() => removeClaim(row.claim.id)} className="min-h-11 rounded border border-slate-500 px-3 py-1 text-xs font-semibold underline">Remover</button>
                      </div>
                      <p className="mt-2 font-semibold text-slate-950">{row.claim.text}</p>
                      <p className="mt-1 text-xs text-slate-800">
                        Evidências vinculadas: {row.linkedCount} ({row.supportsCount} favorável(is), {row.challengesCount} contraevidência(s), {row.verifiedHashCount} hash(es) conferido(s) · Qualidade declarada: {row.qualityBreakdown.high} alta, {row.qualityBreakdown.moderate} moderada, {row.qualityBreakdown.limited} limitada, {row.qualityBreakdown.unverified} não avaliada).
                      </p>
                      {row.claim.uncertainty && <p className="mt-1 text-xs text-slate-700"><strong>Incerteza/limite:</strong> {row.claim.uncertainty}</p>}
                      {row.claim.alternativeExplanations && <p className="mt-1 text-xs text-slate-700"><strong>Explicações alternativas / confundidores:</strong> {row.claim.alternativeExplanations}</p>}
                      {row.hasGaps ? (
                        <p className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-950">
                          <strong>Lacunas detectadas:</strong> {row.gapNotes.join(" ")}
                        </p>
                      ) : (
                        <p className="mt-2 rounded border border-emerald-300 bg-emerald-50 p-2 text-xs text-emerald-950">
                          Rastreabilidade documental básica completa para revisão humana.
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <form onSubmit={submitClaim} className="grid gap-3 rounded-xl border border-slate-300 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-semibold" htmlFor="claim-kind">Classificação epistêmica
                  <select id="claim-kind" value={claimKind} onChange={(e) => setClaimKind(e.target.value as StatementEpistemicKind)} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal">
                    <option value="fact">Fato observado</option>
                    <option value="hypothesis">Hipótese de trabalho</option>
                    <option value="interpretation">Interpretação / limitação</option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-semibold" htmlFor="claim-uncertainty">Incerteza ou limite metodológico
                  <input id="claim-uncertainty" maxLength={400} value={claimUncertainty} onChange={(e) => setClaimUncertainty(e.target.value)} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" placeholder="Ex.: janela curta, denominador parcial..." />
                </label>
              </div>
              <label className="grid gap-1 text-sm font-semibold" htmlFor="claim-text">Descrição do fato, hipótese ou interpretação
                <textarea id="claim-text" required maxLength={600} value={claimText} onChange={(e) => setClaimText(e.target.value)} className="min-h-20 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 text-sm font-semibold" htmlFor="claim-alternatives">Explicações alternativas e fatores de confusão (opcional)
                <textarea id="claim-alternatives" maxLength={500} value={claimAlternativeExplanations} onChange={(e) => setClaimAlternativeExplanations(e.target.value)} className="min-h-16 rounded-md border border-slate-500 px-3 py-2 font-normal" placeholder="Ex.: sazonalidade, calmaria de vento, mudança na cobertura da estação..." />
              </label>
              {current.evidence.length > 0 && (
                <fieldset className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <legend className="px-1 text-xs font-bold text-slate-900">Vincular fichas de evidência existentes</legend>
                  <div className="grid gap-2">
                    {current.evidence.map((ev) => (
                      <label key={ev.id} className="flex min-h-11 items-center gap-2 text-xs text-slate-900">
                        <input
                          type="checkbox"
                          checked={claimEvidenceIds.includes(ev.id)}
                          onChange={(e) => setClaimEvidenceIds((prev) => e.target.checked ? [...prev, ev.id] : prev.filter((id) => id !== ev.id))}
                        />
                        <span><strong>[{ev.polarity}]</strong> {ev.sourceId} — {ev.statement.slice(0, 80)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {claimMessage && <p role="status" aria-live="polite" className="text-sm font-medium text-slate-900">{claimMessage}</p>}
              <button type="submit" className="min-h-11 rounded-lg border border-brand-primary bg-white px-4 py-2 text-sm font-bold text-brand-primary hover:bg-brand-primary-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                Registrar na matriz de rastreabilidade
              </button>
            </form>
          </SurfaceCard>

          <SurfaceCard role="region" aria-label="Adicionar evidência" className="space-y-4 p-5">
            <PortalSectionHeader eyebrow="Adicionar ficha" title="Registrar uma evidência" subtitle="O arquivo selecionado será lido apenas em memória para comparar seu SHA-256; não será armazenado pelo aplicativo." />
            <form onSubmit={submitEvidence} className="grid min-w-0 gap-4 sm:grid-cols-2">
              <label className="grid gap-1 font-semibold sm:col-span-2" htmlFor="evidence-statement">Observação documentada
                <textarea id="evidence-statement" required maxLength={1000} value={form.statement} onChange={(event) => setForm({ ...form, statement: event.target.value })} className="min-h-24 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-polarity">Relação com a hipótese
                <select id="evidence-polarity" value={form.polarity} onChange={(event) => setForm({ ...form, polarity: event.target.value as EvidencePolarity })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal">
                  <option value="supports">Evidência favorável</option><option value="challenges">Contraevidência</option><option value="context">Contexto</option>
                </select>
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-source-id">Identificador da fonte
                <input id="evidence-source-id" required maxLength={120} value={form.sourceId} onChange={(event) => setForm({ ...form, sourceId: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold sm:col-span-2" htmlFor="evidence-url">URL pública da fonte
                <input id="evidence-url" type="url" required value={form.sourceUrl} onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })} className="min-h-11 min-w-0 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold sm:col-span-2" htmlFor="evidence-hash">SHA-256 dos bytes originais
                <input id="evidence-hash" required minLength={64} maxLength={64} pattern="[a-fA-F0-9]{64}" value={form.sourceSha256} onChange={(event) => setForm({ ...form, sourceSha256: event.target.value })} className="min-h-11 min-w-0 rounded-md border border-slate-500 px-3 py-2 font-mono text-sm font-normal" aria-describedby="evidence-hash-help" />
                <span id="evidence-hash-help" className="text-sm font-normal">A ficha só conta como conferida após comparar o arquivo-fonte abaixo.</span>
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-variable">Variável
                <input id="evidence-variable" required value={form.variable} onChange={(event) => setForm({ ...form, variable: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-unit">Unidade
                <input id="evidence-unit" required value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-method">Método de aquisição/transformação
                <input id="evidence-method" required value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-time-basis">Base temporal
                <select id="evidence-time-basis" value={form.timestampBasis} onChange={(event) => setForm({ ...form, timestampBasis: event.target.value as TimestampBasis })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal">
                  <option value="utc-window">Intervalo UTC verificado</option><option value="label-only">Rótulo temporal apenas</option><option value="local-time">Horário local</option><option value="unknown">Desconhecida</option>
                </select>
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-interval">Intervalo (minutos)
                <input id="evidence-interval" type="number" required min="1" step="1" value={form.samplingIntervalMinutes} onChange={(event) => setForm({ ...form, samplingIntervalMinutes: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-start">Início do período (UTC)
                <input id="evidence-start" type="date" required value={form.periodStart} onChange={(event) => setForm({ ...form, periodStart: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-end">Fim do período (UTC)
                <input id="evidence-end" type="date" required value={form.periodEnd} onChange={(event) => setForm({ ...form, periodEnd: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-count">Observações presentes
                <input id="evidence-count" type="number" required min="0" step="1" value={form.observedCount} onChange={(event) => setForm({ ...form, observedCount: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-denominator">Denominador (deixe vazio se desconhecido)
                <input id="evidence-denominator" type="number" min="1" step="1" value={form.denominator} onChange={(event) => setForm({ ...form, denominator: event.target.value })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-denominator-definition">Definição do denominador ou motivo da ausência
                <input id="evidence-denominator-definition" required maxLength={300} value={form.denominatorDefinition} onChange={(event) => setForm({ ...form, denominatorDefinition: event.target.value })} className="min-h-11 min-w-0 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              <label className="grid gap-1 font-semibold" htmlFor="evidence-quality">Qualidade metodológica da fonte
                <select id="evidence-quality" value={form.sourceQuality} onChange={(event) => setForm({ ...form, sourceQuality: event.target.value as EvidenceSourceQuality })} className="min-h-11 rounded-md border border-slate-500 px-3 py-2 font-normal">
                  <option value="unverified">Não avaliada nesta sessão</option>
                  <option value="high">Alta (estação/censo validado)</option>
                  <option value="moderate">Moderada (com lacunas declaradas)</option>
                  <option value="limited">Limitada (janela curta ou indireta)</option>
                </select>
              </label>
              <label className="grid gap-1 font-semibold sm:col-span-2" htmlFor="evidence-quality-note">Justificativa breve de qualidade metodológica (opcional)
                <input id="evidence-quality-note" maxLength={300} value={form.sourceQualityNote} onChange={(event) => setForm({ ...form, sourceQualityNote: event.target.value })} placeholder="Ex.: estação de referência com 92% de horas válidas; modelo regional de ~0,5°" className="min-h-11 min-w-0 rounded-md border border-slate-500 px-3 py-2 font-normal" />
              </label>
              {evidenceMessage && <p role="status" aria-live="polite" className="sm:col-span-2 rounded-md border p-3">{evidenceMessage}</p>}
              <button type="submit" className="min-h-11 rounded-lg bg-brand-primary px-4 py-2 font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:col-span-2">Adicionar ficha</button>
            </form>
          </SurfaceCard>
        </div> : <SurfaceCard className="p-6" aria-live="polite">
          <h2 className="text-xl font-bold">Comece com uma pergunta</h2>
          <p className="mt-2 text-base leading-relaxed">Crie um rascunho local. A ferramenta organiza proveniência e limitações; não coleta dados automaticamente nem publica resultados.</p>
        </SurfaceCard>}
      </div>

      <Suspense fallback={<p className="text-sm text-slate-700">Carregando bancada socioambiental integrada…</p>}>
        <SocioenvironmentalWorkbench />
      </Suspense>

      <SurfaceCard role="region" aria-label="Referência de fontes públicas monitoradas" className="min-w-0 space-y-4 p-5">
        <PortalSectionHeader eyebrow="Motores públicos integrados" title="Referência de fontes públicas monitoradas" subtitle="Resumo operacional público sanitizado. Dossiês internos de trabalho não são carregados nem expostos no portal." />
        <p role="status" aria-live="polite" className="text-sm text-slate-700">{sourceStatusNote}</p>
        {sourceStatus && (
          <ul className="grid gap-3 sm:grid-cols-3">
            {sourceStatus.sources.map((src) => (
              <li key={src.sourceId} className="min-w-0 rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm">
                <p className="break-words font-bold text-slate-900">{src.sourceId}</p>
                <p className="mt-1 text-slate-800">Estado: {src.operationalStatus === "available" ? "disponível" : "indisponível"} · {src.freshness}</p>
                <p className="mt-1 text-slate-700">Licença: {src.licenseStatus} · Redistribuição: {src.redistribution}</p>
                <p className="mt-1 break-words text-xs text-slate-700">Última coleta: {src.lastSuccessfulAcquisitionAt ?? "não registrada"}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-3 pt-1">
          <Link to="/qualidade-ar/inea" className="min-h-11 inline-flex items-center rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold underline">Radar INEA</Link>
          <Link to="/qualidade-ar/inea/metodologia" className="min-h-11 inline-flex items-center rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold underline">Metodologia e dados abertos</Link>
          <Link to="/mapa" className="min-h-11 inline-flex items-center rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold underline">Atlas territorial</Link>
          <Link to="/status" className="min-h-11 inline-flex items-center rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold underline">Status do sistema</Link>
        </div>
      </SurfaceCard>
    </PortalPageShell>
  );
}
