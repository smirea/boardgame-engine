const AUTOFILL_OPT_OUT: Readonly<Record<string, string>> = {
  autocomplete: "off",
  "data-1p-ignore": "true",
  "data-lpignore": "true",
  "data-bwignore": "true",
  "data-form-type": "other",
  "data-protonpass-ignore": "true",
};

const FIELD_SELECTOR = "input, textarea, select, form";

function stamp(root: ParentNode): void {
  const found =
    root instanceof Element && root.matches(FIELD_SELECTOR)
      ? [root, ...root.querySelectorAll(FIELD_SELECTOR)]
      : root.querySelectorAll(FIELD_SELECTOR);
  for (const field of found) {
    for (const [name, value] of Object.entries(AUTOFILL_OPT_OUT)) {
      field.setAttribute(name, value);
    }
  }
}

// Suppresses password manager and browser autofill overlays on every input, including dynamically mounted ones.
export function blockAutofill(
  root: Element | null = typeof document !== "undefined" ? document.documentElement : null,
): () => void {
  if (typeof document === "undefined" || !root) return () => {};
  stamp(root);
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element) stamp(node);
      }
    }
  });
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}
