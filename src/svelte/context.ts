import { getContext, onDestroy, setContext } from "svelte";
import { Covers, ViewState } from "../browser/keys.ts";

const COVERS_KEY = Symbol("boardgame-engine:covers");
const VIEW_STATE_KEY = Symbol("boardgame-engine:view-state");

export function provideCovers(covers = new Covers()): Covers {
  return setContext(COVERS_KEY, covers);
}

export function useCovers(): Covers | undefined {
  return getContext<Covers | undefined>(COVERS_KEY);
}

export function closeOnEscape(close: () => void): void {
  const covers = useCovers();
  if (covers) onDestroy(covers.add(close));
}

export function provideViewState(viewState = new ViewState()): ViewState {
  return setContext(VIEW_STATE_KEY, viewState);
}

export function useViewState(): ViewState | undefined {
  return getContext<ViewState | undefined>(VIEW_STATE_KEY);
}

export function keepViewState<T>(name: string, read: () => T, write: (value: T) => void): void {
  const state = useViewState();
  if (state) onDestroy(state.register(name, { read, write }));
}
