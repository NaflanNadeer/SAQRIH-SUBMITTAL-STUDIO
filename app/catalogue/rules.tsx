"use client";
import { useState } from "react";
export function Rules({
  options,
  initial,
  allowed,
  ar,
}: {
  options: Record<string, string[]>;
  initial: string;
  allowed: string[];
  ar: boolean;
}) {
  const [selected, set] = useState(initial);
  const labels: Record<string, string> = {
    length: "الطول",
    pressure: "الضغط",
    mass: "الكتلة",
    power: "القدرة",
    temperature: "درجة الحرارة",
    ratio: "النسبة",
    count: "العدد",
    text: "نص",
  };
  return (
    <>
      <label>
        {ar ? "نوع الخاصية" : "Attribute type"}
        <select
          name="dimension"
          value={selected}
          onChange={(e) => set(e.target.value)}
        >
          {["text", ...Object.keys(options)].map((k) => (
            <option key={k} value={k}>
              {ar ? labels[k] : k}
            </option>
          ))}
        </select>
      </label>
      {selected !== "text" && (
        <fieldset key={selected}>
          <legend>{ar ? "الوحدات المسموحة" : "Allowed units"}</legend>
          {options[selected].map((u) => (
            <label key={u}>
              <input
                type="checkbox"
                name="units"
                value={u}
                defaultChecked={initial === selected && allowed.includes(u)}
              />
              <bdi>{u}</bdi>
            </label>
          ))}
        </fieldset>
      )}
    </>
  );
}
