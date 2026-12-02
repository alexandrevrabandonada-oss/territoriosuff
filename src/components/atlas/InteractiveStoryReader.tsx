import { useEffect, useState } from "react";

import { GlossaryTerm } from "../science/GlossaryTerm";
import {
  isSonificationSupported,
  isSpeechSupported,
  sonifyNumericSeries,
  speakEditorialText,
  stopEditorialSpeech,
  type SonificationController
} from "../../lib/dataSonification";
import { prefersReducedMotion, startSafeViewTransition } from "../../lib/viewTransitions";

export interface StoryChapter {
  id: string;
  stepLabel: string;
  title: string;
  lead: string;
  explanation: string;
  metricTitle: string;
  series: Array<{ label: string; value: number; unit: string }>;
  caution: string;
  source: string;
}

const AIR_HEALTH_CHAPTERS: StoryChapter[] = [
  {
    id: "por-que-medir",
    stepLabel: "Capítulo 1 de 5",
    title: "Por que monitorar partículas finas separando fontes oficiais e coleta universitária?",
    lead: "Volta Redonda reúne rede estadual histórica do INEA e sensores universitários da UFF/Aurassure em estágios distintos de validação.",
    explanation:
      "Publicar números brutos sem calibração induz interpretações incorretas. Por isso, o SEMEAR exibe séries históricas validadas no Radar INEA e restringe a rede UFF/Aurassure à transparência operacional (%) enquanto concentrações seguem em revisão técnica.",
    metricTitle: "Cobertura comparada de fontes monitoradas no portal",
    series: [
      { label: "Estações fixas INEA (série 2020–2026)", value: 3, unit: "estações" },
      { label: "Estações UFF/Aurassure (operação 24h)", value: 3, unit: "estações" },
      { label: "Meses contínuos SIH-SUS analisados", value: 81, unit: "meses" }
    ],
    caution: "Cobertura de envio (%) nunca equivale à qualidade do ar respirado.",
    source: "Governança Científica SEMEAR · REL-34-A e /dados"
  },
  {
    id: "estacoes-inea",
    stepLabel: "Capítulo 2 de 5",
    title: "O que as 3 estações do INEA registraram acima da referência da OMS 2021?",
    lead: "Entre 2020 e 2026, Belmonte, Retiro e Santa Cecília acumularam 304 estação-dias de PM10 e 466 estação-dias de PM2.5 acima da referência diária da OMS.",
    explanation:
      "Retiro concentra a maior parcela de registros acima da referência em PM10 (169 estação-dias) e PM2.5 (203 estação-dias), seguido por Belmonte e Santa Cecília. Diferenças de cobertura mensal influenciam os totais observados.",
    metricTitle: "Soma de estação-dias PM10 + PM2.5 acima da OMS 2021 (2020–2026)",
    series: [
      { label: "VR - Belmonte (PM10: 109 · PM2.5: 131)", value: 240, unit: "estação-dias" },
      { label: "VR - Retiro (PM10: 169 · PM2.5: 203)", value: 372, unit: "estação-dias" },
      { label: "VR - Santa Cecília (PM10: 26 · PM2.5: 132)", value: 158, unit: "estação-dias" }
    ],
    caution: "Meses com falhas de sensor não devem ser lidos como ausência de episódios.",
    source: "INEA / Dados Abertos RJ · Estudo REL-34-A"
  },
  {
    id: "unidade-estacao-dia",
    stepLabel: "Capítulo 3 de 5",
    title: "Entendendo a unidade: estação-dia não é dia distinto do calendário",
    lead: "Quando 3 estações ultrapassam 45 µg/m³ de PM10 em uma mesma quarta-feira de inverno, contabilizam-se 3 estação-dias.",
    explanation:
      "Somar estações sem explicitar a unidade pode sugerir mais dias críticos no ano do que ocorreram de fato. Esta narrativa torna o denominador explícito antes de qualquer conclusão territorial.",
    metricTitle: "Exemplo ilustrativo de contabilização numérica",
    series: [
      { label: "Dias distintos de calendário no evento", value: 1, unit: "dia" },
      { label: "Estações simultaneamente acima do limite", value: 3, unit: "estações" },
      { label: "Total contabilizado em estação-dias", value: 3, unit: "estação-dias" }
    ],
    caution: "Sempre verifique a unidade exibida no rótulo do gráfico ou CSV.",
    source: "Critério metodológico Radar INEA SEMEAR"
  },
  {
    id: "sazonalidade-saude",
    stepLabel: "Capítulo 4 de 5",
    title: "Sazonalidade respiratória (12.069 internações SUS) e cuidado contra falácia ecológica",
    lead: "De jan/2020 a set/2026, Volta Redonda acumulou 12.069 internações respiratórias pelo SUS, com picos recorrentes entre maio e agosto.",
    explanation:
      "Inverno seco eleva simultaneamente material particulado (menor dispersão atmosférica) e infecções virais respiratórias. Comparar a estação Belmonte às internações municipais orienta prevenção, mas não prova causa individual.",
    metricTitle: "Internações respiratórias SUS anuais em Volta Redonda (J00–J99)",
    series: [
      { label: "2020", value: 986, unit: "AIH" },
      { label: "2021", value: 1253, unit: "AIH" },
      { label: "2022", value: 1703, unit: "AIH" },
      { label: "2023", value: 2033, unit: "AIH" },
      { label: "2024", value: 2372, unit: "AIH" },
      { label: "2025 (provisório)", value: 2283, unit: "AIH" }
    ],
    caution: "Correlação ecológica municipal não equivale a risco individual nem inclui rede privada.",
    source: "DATASUS SIH-SUS + INEA · Estudo REL-34-E"
  },
  {
    id: "contraevidencias",
    stepLabel: "Capítulo 5 de 5",
    title: "Contraevidências, lacunas e o que ainda precisa de homologação",
    lead: "Ciência pública honesta expõe o que ainda não sabemos: lacunas em estações, 21 meses provisórios no SUS e sensores UFF em calibração.",
    explanation:
      "Nenhum painel deste portal substitui diagnóstico médico, perícia judicial ou validação regulatória do órgão ambiental. Os dados abertos podem ser auditados integralmente na página do estudo ou baixados com metadados completos.",
    metricTitle: "Resumo dos limites documentados no ciclo atual",
    series: [
      { label: "Meses provisórios no SIH-SUS (2025–2026)", value: 21, unit: "meses" },
      { label: "Meses de asma suprimidos por sigilo (<5)", value: 23, unit: "meses" },
      { label: "Registros desabilitados no CNES", value: 108, unit: "cadastros" }
    ],
    caution: "Rascunhos locais em /investigacao não são publicações definitivas até revisão humana.",
    source: "Política Editorial Científica SEMEAR"
  }
];

interface InteractiveStoryReaderProps {
  title?: string;
  initialChapterIndex?: number;
}

export function InteractiveStoryReader({
  title = "Narrativa científica interativa: Ar, Sazonalidade e Saúde Coletiva",
  initialChapterIndex = 0
}: InteractiveStoryReaderProps) {
  const [chapterIndex, setChapterIndex] = useState(
    Math.min(Math.max(0, initialChapterIndex), AIR_HEALTH_CHAPTERS.length - 1)
  );
  const [staticMode, setStaticMode] = useState(false);
  const [sonifying, setSonifying] = useState(false);
  const [activeAudioBar, setActiveAudioBar] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [copiedChapter, setCopiedChapter] = useState(false);

  const chapter = AIR_HEALTH_CHAPTERS[chapterIndex];
  const maxVal = Math.max(1, ...chapter.series.map((s) => s.value));
  const sonificationAvailable = typeof window !== "undefined" && isSonificationSupported();
  const speechAvailable = typeof window !== "undefined" && isSpeechSupported();

  useEffect(() => {
    if (prefersReducedMotion()) setStaticMode(true);
  }, []);

  useEffect(() => {
    let activeController: SonificationController | null = null;
    if (sonifying) {
      activeController = sonifyNumericSeries(
        chapter.series.map((s) => s.value),
        {
          onStep: (idx) => setActiveAudioBar(idx),
          onEnd: () => {
            setSonifying(false);
            setActiveAudioBar(null);
          }
        }
      );
      if (!activeController) setSonifying(false);
    }
    return () => {
      activeController?.stop();
    };
  }, [sonifying, chapter]);

  useEffect(() => {
    return () => stopEditorialSpeech();
  }, [chapterIndex]);

  function goToChapter(nextIndex: number) {
    setSonifying(false);
    stopEditorialSpeech();
    setSpeaking(false);
    const bounded = Math.min(Math.max(0, nextIndex), AIR_HEALTH_CHAPTERS.length - 1);
    if (staticMode) {
      setChapterIndex(bounded);
    } else {
      startSafeViewTransition(() => setChapterIndex(bounded));
    }
  }

  function toggleSpeech() {
    if (speaking) {
      stopEditorialSpeech();
      setSpeaking(false);
      return;
    }
    const ok = speakEditorialText(
      `${chapter.title}. ${chapter.lead} ${chapter.explanation} Atenção: ${chapter.caution}`,
      "pt-BR",
      () => setSpeaking(false)
    );
    setSpeaking(ok);
  }

  function copyChapterShareLink() {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("capitulo", String(chapterIndex + 1));
    navigator.clipboard?.writeText(url.toString()).catch(() => {});
    setCopiedChapter(true);
    window.setTimeout(() => setCopiedChapter(false), 2500);
  }

  return (
    <section
      aria-labelledby="story-reader-heading"
      className="atlas-panel space-y-5 border border-slate-300 bg-white p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <span className="inline-block rounded border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-xs font-extrabold text-indigo-950">
            Ciência Visual · Leitura aberta interativa
          </span>
          <h2 id="story-reader-heading" className="mt-1.5 text-xl font-black text-slate-900">
            {title}
          </h2>
          <p className="mt-1 text-xs text-slate-700">
            Inclui <GlossaryTerm term="PM10" />, <GlossaryTerm term="PM2.5" />, <GlossaryTerm term="estação-dia" /> e <GlossaryTerm term="SIH-SUS" /> em linguagem gradual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStaticMode((v) => !v)}
            aria-pressed={staticMode}
            className="min-h-9 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
          >
            {staticMode ? "Modo estático ativo" : "Alternar modo sem transições"}
          </button>
          <button
            type="button"
            onClick={copyChapterShareLink}
            className="min-h-9 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-brand-primary hover:bg-blue-50"
          >
            {copiedChapter ? "Link do capítulo copiado" : "Compartilhar capítulo"}
          </button>
        </div>
      </div>

      {/* Barra de capítulos acessível por teclado */}
      <div
        role="tablist"
        aria-label="Capítulos da narrativa científica"
        className="flex flex-wrap gap-1.5"
      >
        {AIR_HEALTH_CHAPTERS.map((ch, idx) => {
          const selected = idx === chapterIndex;
          return (
            <button
              key={ch.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => goToChapter(idx)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") goToChapter(idx + 1);
                else if (e.key === "ArrowLeft") goToChapter(idx - 1);
                else if (e.key === "Home") goToChapter(0);
                else if (e.key === "End") goToChapter(AIR_HEALTH_CHAPTERS.length - 1);
              }}
              className={`min-h-9 rounded-md border px-3 py-1.5 text-xs font-bold ${
                selected
                  ? "border-brand-primary bg-brand-primary text-white"
                  : "border-slate-300 bg-slate-50 text-slate-900 hover:border-brand-primary"
              }`}
            >
              Cap. {idx + 1}
            </button>
          );
        })}
      </div>

      {/* Conteúdo coordenado do capítulo */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <p className="text-xs font-extrabold uppercase tracking-wide text-brand-primary">
            {chapter.stepLabel}
          </p>
          <h3 className="text-lg font-black leading-snug text-slate-900">{chapter.title}</h3>
          <p className="text-sm font-semibold leading-relaxed text-slate-900">{chapter.lead}</p>
          <p className="text-sm leading-relaxed text-slate-700">{chapter.explanation}</p>

          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
            <strong>Limite e contraevidência:</strong> {chapter.caution}
          </p>
          <p className="text-xs text-slate-700">
            <strong>Fonte rastreável:</strong> {chapter.source}
          </p>

          {(sonificationAvailable || speechAvailable) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {sonificationAvailable && (
                <button
                  type="button"
                  onClick={() => setSonifying((v) => !v)}
                  className="min-h-9 rounded-md border border-slate-400 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-50"
                >
                  {sonifying ? "Parar sonificação" : "Ouvir gráfico (sonificação)"}
                </button>
              )}
              {speechAvailable && (
                <button
                  type="button"
                  onClick={toggleSpeech}
                  className="min-h-9 rounded-md border border-slate-400 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-50"
                >
                  {speaking ? "Parar leitura em voz alta" : "Ler capítulo em voz alta"}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-[#f8fafc] p-4 lg:col-span-6">
          <h4 className="text-sm font-black text-slate-900">{chapter.metricTitle}</h4>
          {chapter.id === "por-que-medir" ? (
            <div className="grid gap-2.5 sm:grid-cols-3">
              {chapter.series.map((pt, idx) => (
                <div
                  key={pt.label}
                  className={`rounded-lg border p-3 text-xs ${
                    activeAudioBar === idx ? "border-brand-primary bg-blue-50" : "border-slate-200 bg-white"
                  }`}
                >
                  <span className="semear-num block text-xl font-black text-brand-primary">
                    {pt.value.toLocaleString("pt-BR")} {pt.unit}
                  </span>
                  <span className="mt-1 block font-semibold text-slate-800">{pt.label}</span>
                </div>
              ))}
            </div>
          ) : (
          <div className="space-y-2.5">
            {chapter.series.map((pt, idx) => {
              const pct = Math.max(4, Math.round((pt.value / maxVal) * 100));
              const highlighted = activeAudioBar === idx;
              return (
                <div
                  key={pt.label}
                  className={`rounded-lg border p-2.5 text-xs ${
                    highlighted ? "border-brand-primary bg-blue-50" : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex flex-col gap-0.5 font-bold text-slate-900 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-2">
                    <span>{pt.label}</span>
                    <span className="semear-num">
                      {pt.value.toLocaleString("pt-BR")} {pt.unit}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                    <div
                      className={`h-full rounded-full bg-brand-primary ${staticMode ? "" : "transition-all duration-300"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      </div>

      {/* Navegação sequencial */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <button
          type="button"
          onClick={() => goToChapter(chapterIndex - 1)}
          disabled={chapterIndex === 0}
          className="atlas-btn-secondary min-h-10 text-xs disabled:opacity-45"
        >
          ← Capítulo anterior
        </button>
        <span className="text-xs font-bold text-slate-700" aria-live="polite">
          {chapterIndex + 1} / {AIR_HEALTH_CHAPTERS.length}
        </span>
        <button
          type="button"
          onClick={() => goToChapter(chapterIndex + 1)}
          disabled={chapterIndex === AIR_HEALTH_CHAPTERS.length - 1}
          className="atlas-btn-primary min-h-10 text-xs disabled:opacity-45"
        >
          Próximo capítulo →
        </button>
      </div>
    </section>
  );
}
