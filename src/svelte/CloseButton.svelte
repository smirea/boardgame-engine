<script lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements";

  type Props = Omit<HTMLButtonAttributes, "onclick" | "children"> & {
    label: string;
    onclick: () => void;
    testid?: string;
  };

  let { label, onclick, testid, class: className = "", ...rest }: Props = $props();
</script>

<button
  type="button"
  class="bge-close {className}"
  {onclick}
  aria-label={label}
  data-testid={testid}
  {...rest}
>×</button>

<style>
  .bge-close {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--bge-close-size, 2rem);
    height: var(--bge-close-size, 2rem);
    margin-left: auto;
    padding: 0;
    border: var(--bge-close-border, 1px solid color-mix(in srgb, currentColor 38%, transparent));
    border-radius: var(--bge-close-radius, 50%);
    background: var(--bge-close-bg, transparent);
    color: var(--bge-close-color, inherit);
    font: inherit;
    font-size: var(--bge-close-font-size, var(--font-size-sheet-title, 1.25rem));
    line-height: 1;
    cursor: pointer;
    transition:
      border-color var(--duration-fast, 140ms) var(--ease-mechanical, ease),
      background var(--duration-fast, 140ms) var(--ease-mechanical, ease);
  }

  .bge-close:hover {
    border-color: var(--bge-close-hover-border, color-mix(in srgb, currentColor 75%, transparent));
    background: var(--bge-close-hover-bg, color-mix(in srgb, currentColor 9%, transparent));
  }
</style>
