<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";
  import CloseButton from "./CloseButton.svelte";
  import { DEFAULT_TABLETOP_HOTKEYS } from "./hotkeys.ts";
  import type { HotkeySection } from "./hotkeys.ts";

  type Props = Omit<HTMLAttributes<HTMLElement>, "title" | "children"> & {
    title?: string;
    sections?: readonly HotkeySection[];
    onclose: () => void;
    testid?: string;
  };

  let {
    title = "Keyboard shortcuts",
    sections = DEFAULT_TABLETOP_HOTKEYS,
    onclose,
    testid = "hotkeys-dialog",
    class: className = "",
    ...rest
  }: Props = $props();
</script>

<section class="bge-hotkeys {className}" data-testid={testid} {...rest}>
  <header>
    <h2>{title}</h2>
    <CloseButton label={`Close ${title.toLowerCase()}`} onclick={onclose} />
  </header>

  <div class="sections">
    {#each sections as section (section.heading)}
      <div class="group">
        <h3>{section.heading}</h3>
        <dl>
          {#each section.rows as row (row.label)}
            <dt>
              {#each row.keys as key, index (key)}
                {#if index > 0}<span class="sep">{row.join ?? "/"}</span>{/if}
                <kbd>{key}</kbd>
              {/each}
            </dt>
            <dd>{row.label}</dd>
          {/each}
        </dl>
      </div>
    {/each}
  </div>
</section>

<style>
  .bge-hotkeys {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    width: min(var(--bge-hotkeys-width, 31rem), 92vw);
    max-height: min(84vh, var(--bge-hotkeys-max-height, 38rem));
    padding: 1.15rem 1.35rem 1.25rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(226 220 200 / 0.28)));
    border-radius: 4px;
    background: var(--surface-panel-solid, var(--panel-solid, #181d22));
    box-shadow: 0 1.4rem 3.5rem rgb(0 0 0 / 0.65);
    color: var(--ink-primary, var(--ink, #e2dcc8));
    font-family: var(--font-ui, ui-sans-serif, system-ui, sans-serif);
    overflow: auto;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding-bottom: 0.55rem;
    border-bottom: 1px solid var(--border-subtle, var(--line, rgb(226 220 200 / 0.14)));
  }

  h2 {
    margin: 0;
    font-family: var(--font-display, ui-sans-serif, system-ui, sans-serif);
    font-size: var(--bge-hotkeys-title-size, var(--font-size-overlay-title, 1.4rem));
    font-weight: 400;
    line-height: 1.1;
  }

  .sections {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
  }

  .group h3 {
    margin: 0 0 0.4rem;
    color: var(--ink-muted, var(--muted, #939da6));
    font-size: var(--bge-hotkeys-heading-size, var(--font-size-label, 0.72rem));
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: center;
    gap: 0.42rem 1rem;
    margin: 0;
  }

  dt {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.28rem;
    white-space: nowrap;
  }

  .sep {
    color: var(--ink-muted, var(--muted, #939da6));
    font-size: var(--bge-hotkeys-key-size, var(--font-size-control, 0.72rem));
  }

  kbd {
    padding: 0.14rem 0.45rem;
    border: 1px solid var(--border-strong, var(--line-strong, rgb(226 220 200 / 0.28)));
    border-radius: 3px;
    background: var(--wash-subtle, var(--wash, rgb(226 220 200 / 0.06)));
    color: var(--surface-paper, var(--paper, #e2dcc8));
    font-family: var(--font-ui, ui-sans-serif, system-ui, sans-serif);
    font-size: var(--bge-hotkeys-key-size, var(--font-size-control, 0.76rem));
    font-weight: 600;
    line-height: 1.25;
  }

  dd {
    margin: 0;
    color: var(--ink-primary, var(--ink, #e2dcc8));
    font-size: var(--bge-hotkeys-label-size, var(--font-size-body, 0.88rem));
    line-height: 1.3;
  }
</style>
