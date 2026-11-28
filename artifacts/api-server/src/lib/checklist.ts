export const STANDARD_CHECKLIST: { key: string; label: string }[] = [
  { key: "brakes", label: "Frâne" },
  { key: "fluids", label: "Nivele lichide" },
  { key: "tires", label: "Anvelope" },
  { key: "lights", label: "Sistem de iluminare" },
  { key: "battery", label: "Baterie" },
  { key: "suspension", label: "Suspensie" },
  { key: "exhaust", label: "Sistem de evacuare" },
  { key: "bodywork", label: "Caroserie / curățenie" },
];

const LABEL_BY_KEY = new Map(STANDARD_CHECKLIST.map((item) => [item.key, item.label]));

export function defaultChecklist(): { key: string; checked: boolean }[] {
  return STANDARD_CHECKLIST.map((item) => ({ key: item.key, checked: false }));
}

export function withChecklistLabels(checklist: { key: string; checked: boolean }[] | null | undefined) {
  const list = checklist && checklist.length ? checklist : defaultChecklist();
  return list.map((item) => ({
    key: item.key,
    checked: item.checked,
    label: LABEL_BY_KEY.get(item.key) ?? item.key,
  }));
}
