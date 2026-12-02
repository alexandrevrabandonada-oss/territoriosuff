export type Locale = "pt-BR" | "en" | "es";

export const SUPPORTED_LOCALES: Array<{ id: Locale; label: string; shortLabel: string }> = [
  { id: "pt-BR", label: "Português (Brasil)", shortLabel: "PT" },
  { id: "en", label: "English", shortLabel: "EN" },
  { id: "es", label: "Español", shortLabel: "ES" }
];

const MESSAGES: Record<Locale, Record<string, string>> = {
  "pt-BR": {
    "atlas.title": "SEMEAR Atlas Vivo",
    "atlas.subtitle": "Explore Volta Redonda por bairro, estação, mapa, pergunta, indicador ou estudo — com proveniência explícita e zero caixa-preta.",
    "atlas.mode.explorar": "Explorar",
    "atlas.mode.perguntar": "Perguntar",
    "atlas.mode.aprender": "Aprender",
    "atlas.mode.investigar": "Investigar",
    "atlas.view.map": "Mapa",
    "atlas.view.chart": "Gráfico",
    "atlas.view.table": "Tabela",
    "atlas.ask.placeholder": "Ex.: Como está o monitoramento do ar? Ou saneamento no Retiro?",
    "atlas.ask.submit": "Perguntar ao SEMEAR",
    "atlas.myTerritory.title": "Meu Território (opcional, salvo apenas neste aparelho)",
    "atlas.myTerritory.save": "Fixar bairro atual",
    "atlas.myTerritory.clear": "Limpar bairro salvo",
    "atlas.myTerritory.none": "Nenhum bairro salvo. Escolha qualquer bairro no mapa ou busca para acompanhamento local.",
    "atlas.export.csv": "Baixar recorte CSV",
    "atlas.export.json": "Baixar recorte JSON",
    "atlas.copyLink": "Copiar link compartilhável",
    "atlas.sonify": "Ouvir série (sonificação)",
    "atlas.sonifyStop": "Parar áudio"
  },
  en: {
    "atlas.title": "SEMEAR Living Atlas",
    "atlas.subtitle": "Explore Volta Redonda by neighborhood, station, map, question, indicator, or study — with explicit provenance and zero black-box claims.",
    "atlas.mode.explorar": "Explore",
    "atlas.mode.perguntar": "Ask SEMEAR",
    "atlas.mode.aprender": "Learn",
    "atlas.mode.investigar": "Investigate",
    "atlas.view.map": "Map",
    "atlas.view.chart": "Chart",
    "atlas.view.table": "Table",
    "atlas.ask.placeholder": "E.g.: How is air monitoring? Or sanitation in Retiro?",
    "atlas.ask.submit": "Ask SEMEAR",
    "atlas.myTerritory.title": "My Territory (optional, stored locally on this device)",
    "atlas.myTerritory.save": "Pin current neighborhood",
    "atlas.myTerritory.clear": "Clear saved neighborhood",
    "atlas.myTerritory.none": "No saved neighborhood yet. Select any neighborhood on the map to pin it locally.",
    "atlas.export.csv": "Download CSV slice",
    "atlas.export.json": "Download JSON slice",
    "atlas.copyLink": "Copy shareable link",
    "atlas.sonify": "Listen to series (sonification)",
    "atlas.sonifyStop": "Stop audio"
  },
  es: {
    "atlas.title": "SEMEAR Atlas Vivo",
    "atlas.subtitle": "Explore Volta Redonda por barrio, estación, mapa, pregunta, indicador o estudio — con procedencia explícita y rigor científico.",
    "atlas.mode.explorar": "Explorar",
    "atlas.mode.perguntar": "Preguntar",
    "atlas.mode.aprender": "Aprender",
    "atlas.mode.investigar": "Investigar",
    "atlas.view.map": "Mapa",
    "atlas.view.chart": "Gráfico",
    "atlas.view.table": "Tabla",
    "atlas.ask.placeholder": "Ej.: ¿Cómo está el monitoreo del aire? ¿O el saneamiento en Retiro?",
    "atlas.ask.submit": "Preguntar a SEMEAR",
    "atlas.myTerritory.title": "Mi Territorio (opcional, guardado solo en este dispositivo)",
    "atlas.myTerritory.save": "Fijar barrio actual",
    "atlas.myTerritory.clear": "Borrar barrio guardado",
    "atlas.myTerritory.none": "Ningún barrio guardado. Seleccione un barrio en el mapa para seguimiento local.",
    "atlas.export.csv": "Descargar recorte CSV",
    "atlas.export.json": "Descargar recorte JSON",
    "atlas.copyLink": "Copiar enlace compartible",
    "atlas.sonify": "Escuchar serie (sonificación)",
    "atlas.sonifyStop": "Detener audio"
  }
};

export function translateAtlas(locale: Locale, key: string): string {
  return MESSAGES[locale]?.[key] ?? MESSAGES["pt-BR"][key] ?? key;
}
