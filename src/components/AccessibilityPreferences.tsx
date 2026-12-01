import { useEffect, useState } from "react";

const key = "semear.accessibility";
const sizes = [100, 125, 150, 200] as const;
type Size = (typeof sizes)[number];
type Preferences = { size: Size; contrast: boolean };
const defaults: Preferences = { size: 100, contrast: false };

export function AccessibilityPreferences() {
  const [preferences, setPreferences] = useState(defaults);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved && sizes.includes(saved.size) && typeof saved.contrast === "boolean") {
        setPreferences({ size: saved.size, contrast: saved.contrast });
      }
    } catch {
      // Storage is optional.
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.textSize = String(preferences.size);
    document.documentElement.dataset.highContrast = String(preferences.contrast);
  }, [preferences]);

  function update(value: Preferences) {
    setPreferences(value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // The preference still applies to this page.
    }
  }

  return (
    <details className="accessibility-preferences">
      <summary>Acessibilidade</summary>
      <div className="accessibility-controls">
        <label>
          Tamanho do texto
          <select value={preferences.size} onChange={(event) => {
            const size = Number(event.target.value) as Size;
            if (sizes.includes(size)) update({ ...preferences, size });
          }}>
            {sizes.map((size) => <option key={size} value={size}>{size}%</option>)}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={preferences.contrast}
            onChange={(event) => update({ ...preferences, contrast: event.target.checked })} />
          Reforçar contraste
        </label>
        <button type="button" onClick={() => update(defaults)}>Restaurar padrões</button>
      </div>
    </details>
  );
}
