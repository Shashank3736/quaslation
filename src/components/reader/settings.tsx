"use client";

import { defaults, preferences, type Preferences } from "@/lib/reading";

export function Settings({ value, change }: { value: Preferences; change: (settings: Preferences) => void }) {
  const fieldClass = "min-w-0 rounded-[4px] border border-current/25 bg-transparent px-2 py-1.5 text-sm text-current outline-none transition-colors focus-visible:border-current focus-visible:ring-2 focus-visible:ring-current/20";
  return <div className="grid gap-4 text-sm">
    <div className="grid grid-cols-2 gap-3">
      {(["font", "theme"] as const).map(key => <label key={key} className="grid gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] opacity-70">{key}</span>
        <select aria-label={key === "font" ? "Reading font" : "Reading theme"} value={value[key]} onChange={e => change({ ...value, [key]: e.target.value })}
          className={fieldClass}>
          {preferences.shape[key].options.map(item => <option key={item} className="bg-background text-foreground">{item}</option>)}
        </select>
      </label>)}
    </div>
    {([
      ["size", "Text size", 14, 36, "px"],
      ["line", "Line spacing", 130, 240, "%"],
      ["gap", "Paragraph spacing", 0, 24, "em"],
      ["width", "Column width", 36, 88, "ch"],
    ] as const).map(([key, name, min, max, unit]) => <label key={key} className="grid gap-1.5">
      <span className="flex justify-between gap-2 text-xs font-semibold opacity-80">{name}<span className="font-medium tabular-nums opacity-75">{key === "gap" ? value[key] / 10 : value[key]} {unit}</span></span>
      <input aria-label={name} type="range" min={min} max={max} value={value[key]} className="h-5 w-full accent-current"
        onChange={e => change({ ...value, [key]: e.target.valueAsNumber })} />
    </label>)}
    <button type="button" className="justify-self-start rounded-[2px] text-xs font-semibold underline underline-offset-4 transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current" onClick={() => change(defaults)}>Reset settings</button>
  </div>;
}
