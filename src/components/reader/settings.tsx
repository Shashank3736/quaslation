"use client";

import { defaults, preferences, type Preferences } from "@/lib/reading";

export function Settings({ value, change }: { value: Preferences; change: (settings: Preferences) => void }) {
  return <div className="grid gap-4 text-sm">
    <div className="grid grid-cols-2 gap-3">
      {(["font", "theme"] as const).map(key => <label key={key} className="grid gap-1 capitalize">{key}
        <select aria-label={key === "font" ? "Reading font" : "Reading theme"} value={value[key]} onChange={e => change({ ...value, [key]: e.target.value })}
          className="min-w-0 rounded-md border border-current/30 bg-transparent p-2">
          {preferences.shape[key].options.map(item => <option key={item} className="bg-background text-foreground">{item}</option>)}
        </select>
      </label>)}
    </div>
    {([
      ["size", "Text size", 14, 36, "px"],
      ["line", "Line spacing", 130, 240, "%"],
      ["gap", "Paragraph spacing", 0, 24, "em"],
      ["width", "Column width", 36, 88, "ch"],
    ] as const).map(([key, name, min, max, unit]) => <label key={key} className="grid gap-1">
      <span className="flex justify-between gap-2">{name}<span className="tabular-nums">{key === "gap" ? value[key] / 10 : value[key]} {unit}</span></span>
      <input aria-label={name} type="range" min={min} max={max} value={value[key]} className="h-5 w-full accent-current"
        onChange={e => change({ ...value, [key]: e.target.valueAsNumber })} />
    </label>)}
    <button type="button" className="justify-self-start underline underline-offset-4" onClick={() => change(defaults)}>Reset settings</button>
  </div>;
}
