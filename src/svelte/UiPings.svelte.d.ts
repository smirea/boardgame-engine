import type { Component } from "svelte";
import type { UiPingDomOptions, UiPingView } from "../browser/ui-ping.ts";

export type UiPingsProps = {
  pings: readonly UiPingView[];
  domOptions?: UiPingDomOptions;
  fadeMs?: number;
  border?: import("svelte").Snippet<[color: string, radius: string]>;
};

declare const UiPings: Component<UiPingsProps>;
export default UiPings;
