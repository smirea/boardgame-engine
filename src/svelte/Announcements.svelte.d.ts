import type { Component } from "svelte";
import type { Banner, Toast } from "./announcement-store.svelte.js";

export type AnnouncementsProps = {
  toasts: readonly Toast[];
  banner?: Banner | null;
  showBanner?: boolean;
  showFlash?: boolean;
};

declare const Announcements: Component<AnnouncementsProps>;
export default Announcements;
