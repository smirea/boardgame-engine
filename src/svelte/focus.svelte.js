import { tick } from "svelte";

export function restoreTrigger(origin, options = {}) {
  const focus = document.activeElement;
  if (focus !== document.body && !focus?.closest("[inert]") && focus !== options.returnButton?.()) {
    return;
  }
  if (options.prefer?.()) return;
  if (origin instanceof HTMLElement && origin.isConnected && !origin.closest("[inert]")) {
    origin.focus({ preventScroll: true });
  }
  const restored = document.activeElement;
  if (
    restored === document.body ||
    restored?.closest("[inert]") ||
    restored === options.returnButton?.()
  ) {
    options.fallback?.();
  }
}

export function rememberVote(root, ballot, preventScroll = true) {
  $effect.pre(() => {
    ballot();
    const panel = root();
    const origin = document.activeElement;
    if (
      !panel ||
      !origin ||
      !panel.contains(origin) ||
      !origin.closest(".votes, [data-vote], [data-withdraw]")
    ) {
      return;
    }
    void tick().then(() => {
      const focus = document.activeElement;
      if (
        !panel.isConnected ||
        (focus !== document.body && !(focus === origin && origin.matches(":disabled")))
      ) {
        return;
      }
      const available = (selector) =>
        panel.querySelector(`${selector}:not([inert], [hidden], [inert] *, [hidden] *)`);
      const next =
        available("[data-withdraw]:enabled") ??
        available(":is([data-vote]:checked, button[data-vote][data-briefing-step]):enabled") ??
        available("button[data-vote]:enabled") ??
        available("[data-vote-return]");
      next?.focus({ preventScroll });
    });
  });
}

export function rememberTrigger(open, options) {
  const active = $derived(open());
  const trigger = { current: null };
  $effect.pre(() => {
    if (!active) return;
    trigger.current ??= document.activeElement;
    const scope = trigger.current?.closest("[data-choreography]");
    return () => {
      const origin = trigger.current;
      trigger.current = null;
      void tick().then(() => {
        if (!scope || scope.isConnected) restoreTrigger(origin, options);
      });
    };
  });
  return trigger;
}

export function modalFocus(open, aiming = () => false, options) {
  const trigger = rememberTrigger(() => Boolean(open()), options);
  const visible = $derived(!aiming() && Boolean(open()));
  const selector = options?.focusSelector ?? "[data-table-focus]:enabled";
  const dialog = $state({
    element: null,
    get trigger() {
      return trigger.current;
    },
    set trigger(next) {
      trigger.current = next;
    },
    takeTrigger() {
      const origin = trigger.current;
      trigger.current = null;
      return origin;
    },
  });
  $effect(() => {
    const surface = dialog.element;
    if (!visible || !surface) return;
    surface.inert = false;
    (surface.querySelector(selector) ?? surface).focus({ preventScroll: true });
    return () => {
      surface.inert = true;
    };
  });
  return dialog;
}
