<script lang="ts">
  import { downloadJson } from "../browser/download.ts";

  type Props = {
    error: unknown;
    title?: string;
    message?: string;
    exportSave?: () => string;
    saveFilename?: string;
    onreload?: () => void;
  };

  let {
    error,
    title = "The screen broke",
    message = "Your campaign is safe in this browser. Reloading usually brings the game back where it was.",
    exportSave,
    saveFilename = `save-${new Date().toISOString().slice(0, 10)}.json`,
    onreload,
  }: Props = $props();

  const detail = $derived.by(() => {
    const shown = error as { message?: unknown; stack?: unknown } | null;
    if (typeof shown?.message !== "string") return String(error);
    return typeof shown.stack === "string" && shown.stack.includes(shown.message)
      ? shown.stack
      : shown.message;
  });

  function handleExport() {
    if (!exportSave) return;
    downloadJson(saveFilename, exportSave());
  }

  function handleReload() {
    if (onreload) onreload();
    else location.reload();
  }
</script>

<main class="bge-crash">
  <section>
    <h1>{title}</h1>
    <p>{message}</p>
    <pre>{detail}</pre>
    <div>
      <button type="button" class="primary" onclick={handleReload}>Reload</button>
      {#if exportSave}
        <button type="button" onclick={handleExport}>Export the save first</button>
      {/if}
    </div>
  </section>
</main>

<style>
  .bge-crash {
    position: fixed;
    inset: 0;
    z-index: var(--z-host, 90);
    display: grid;
    place-items: center;
    background: var(--surface-desk, var(--surface-table, var(--table, #111518)));
    color: var(--ink-primary, var(--ink, #e2dcc8));
    font-family: var(--font-ui, ui-sans-serif, system-ui, sans-serif);
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    width: min(32rem, 90vw);
  }

  h1 {
    margin: 0;
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: var(--font-size-display, 2.6rem);
    font-weight: 400;
  }

  p {
    margin: 0;
    color: var(--ink-muted, var(--muted, #939da6));
  }

  pre {
    margin: 0;
    padding: 0.7rem;
    border-left: 2px solid var(--signal-danger, var(--danger, #c93b27));
    background: var(--wash-subtle, var(--wash, rgb(226 220 200 / 0.06)));
    color: var(--signal-danger, var(--danger, #c93b27));
    font-size: var(--font-size-label, 0.75rem);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-height: 50vh;
    overflow: auto;
  }

  div {
    display: flex;
    gap: 0.5rem;
  }

  button {
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(226 220 200 / 0.28)));
    border-radius: 2px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .primary {
    border-color: var(--surface-paper, var(--paper, #e2dcc8));
    background: var(--surface-paper, var(--paper, #e2dcc8));
    color: var(--ink-paper, var(--paper-ink, #1c1915));
    font-weight: 700;
  }
</style>
