<script lang="ts">
  type Props = {
    label: string;
    onclick: () => void;
    testid?: string;
  };

  let { label, onclick, testid }: Props = $props();
</script>

<button type="button" class="bge-close" {onclick} aria-label={label} data-testid={testid}>×</button>

<style>
  .bge-close {
    flex: none;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    margin-left: auto;
    padding: 0;
    border: 1px solid color-mix(in srgb, currentColor 38%, transparent);
    border-radius: 50%;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 1.25rem;
    line-height: 1;
    cursor: pointer;
    transition:
      border-color 140ms ease,
      background 140ms ease;
  }

  .bge-close:hover {
    border-color: color-mix(in srgb, currentColor 75%, transparent);
    background: color-mix(in srgb, currentColor 9%, transparent);
  }
</style>
