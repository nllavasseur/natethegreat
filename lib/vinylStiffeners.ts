const isGate = (s: any) => s && !s.removed && (s.gateType === "walk" || s.gateType === "double" || (s.gateType == null && Boolean(s.gate)));

// Post stiffeners used to be typed in, the ones for gates included. Now every gate brings its own
// two and the number typed is only extras, so an older quote counted its gates' twice. Takes the
// gates' back out of what was typed, once for each quote.
export function withoutDoubledStiffeners(draft: any): any {
  if (!draft || typeof draft !== "object") return draft;
  const segments: any[] = Array.isArray(draft.segments) ? draft.segments : [];
  const cards: any[] = Array.isArray(draft.comboCards) ? draft.comboCards : [];
  const listed = (Array.isArray(draft.takeoffMaterials) ? draft.takeoffMaterials : [])
    .filter((m: any) => /post stiffener/i.test(String(m?.name || "")))
    .reduce((sum: number, m: any) => sum + (Number(m.qty) || 0), 0);
  const isSold = ["sold", "complete"].includes(String(draft.loadedStatus ?? draft.status ?? ""));
  const fix = (details: any, gates: number) => {
    if (!details || typeof details !== "object" || details.vinylStiffenersAreExtra) return details;
    const typed = Math.max(0, Math.floor(Number(details.vinylPostStiffeners) || 0));
    const forGates = gates * 2;
    // Sold with both counted: that's the price they agreed to.
    const isAgreed = isSold && listed > typed;
    const isDoubled = typed > 0 && !isAgreed && (typed === forGates || listed === typed);
    return { ...details, vinylPostStiffeners: isDoubled ? Math.max(0, typed - forGates) : typed, vinylStiffenersAreExtra: true };
  };
  if (!cards.length) return draft.selectedFenceType === "vinyl" ? { ...draft, materialsDetails: fix(draft.materialsDetails, segments.filter(isGate).length) } : draft;
  return {
    ...draft,
    comboCards: cards.map((c) => (c?.fenceType === "vinyl" ? { ...c, materialsDetails: fix(c.materialsDetails, segments.filter((s) => isGate(s) && (s.cardId ?? cards[0]?.id) === c.id).length) } : c))
  };
}
