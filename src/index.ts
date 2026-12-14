export {
  createRng,
  hashSeed,
  nextBool,
  nextFloat,
  nextInt,
  pickOne,
  shuffle,
  weightedPick,
} from "./core/rng.ts";
export type { RngState } from "./core/rng.ts";

export {
  createStackEngine,
  emitFrames,
  findFrameTopDown,
  hasFrame,
  peekFrame,
  popFrame,
  popUndo,
  pushSequence,
  pushUndo,
  resolveStack,
  stackFromSequence,
  withFrameScope,
} from "./core/stack.ts";
export type {
  ResolveStackOptions,
  StackEngine,
  StackEngineConfig,
  StackFrame,
  StackListener,
  StackSession,
  StackStepResult,
  StackTransition,
  UndoableState,
} from "./core/stack.ts";

export { appendLog, entriesSince, LogWatch, nextLogSeq } from "./core/log.ts";
export type { LogEntryBase } from "./core/log.ts";

export { applyPatches, diff, frozen, jsonEqual, reconcile, reconciler } from "./core/patch.ts";
export type { Patch } from "./core/patch.ts";

export {
  assertArray,
  assertBoolean,
  assertInt,
  assertNumber,
  assertOneOf,
  assertString,
  createSaveCodec,
  exactKeys,
  failSave,
  isRecord,
  SaveError,
} from "./core/save.ts";
export type { SaveCodec, SaveCodecConfig, SaveEnvelope } from "./core/save.ts";

export {
  addRecordNote,
  framesOf,
  parseRecording,
  recordStep,
  replayRecording,
  startRecording,
} from "./core/record.ts";
export type { GameRecording, RecordedStep, RecordNote, RecordNoteKind } from "./core/record.ts";

export {
  attachNotesToFrames,
  bubblesAt,
  DEFAULT_NOTE_LINGER,
  DEFAULT_REPLAY_KEYS,
  dwellAt,
  formatReplayClock,
  REPLAY_SPEEDS,
  saidAt,
} from "./core/replay.ts";
export type { ReplayCaptionStep, ReplayMarker, SaidNote } from "./core/replay.ts";

export {
  Deck,
  PiledDeck,
  piledSpecialOdds,
  StandardDeck,
  StratifiedDeck,
  stratifiedDrawOdds,
} from "./core/deck.ts";
export type {
  DeckPileInfo,
  DeckState,
  EmptyDrawPolicy,
  PiledDeckState,
  ShuffleEvent,
  ShuffleKind,
  StratifiedDeckState,
} from "./core/deck.ts";

export { Bag } from "./core/bag.ts";
export type { BagOptions, BagState } from "./core/bag.ts";

export {
  activeSeat,
  advanceTurn,
  createTurnState,
  grantExtraTurn,
  isFinalRoundOver,
  passSeat,
  peekNextTurn,
  placeSeats,
  resetPassed,
  reverseDirection,
  seatOrderFrom,
  skipNextTurn,
  triggerFinalRound,
} from "./core/turns.ts";
export type { FinalRoundState, SeatCorner, TurnDirection, TurnState } from "./core/turns.ts";

export {
  addSeat,
  allReady,
  cancelVote,
  castVote,
  createTableState,
  freeSeat,
  isPlayerSeated,
  joinTable,
  leaveTable,
  resolvePlayerColor,
  resolvePlayerName,
  seatsOfPlayer,
  setReady,
  sortSeats,
  startVote,
  tablePlayers,
  tableVoters,
  takeSeat,
  validatePlayerName,
  voteOutcome,
  waitingOn,
} from "./core/table.ts";
export type {
  PlayerDirectory,
  SeatedPlayer,
  TableState,
  TableVote,
  VoteChoice,
  VoteOutcome,
  VotePolicy,
  Voter,
} from "./core/table.ts";

export {
  decodeStrokes,
  DEFAULT_ERASE_FLUSH_MS,
  DEFAULT_PEN_FLUSH_MS,
  encodeStrokes,
  eraseStrokesAlong,
  eraseStrokesAt,
  isSketchMsg,
  parseCursorPresence,
  parseSketchMsg,
  PING_DURATION_MS,
  simplifyStroke,
  SketchStore,
  strokeLength,
} from "./core/sketch.ts";
export type {
  CursorPresence,
  CursorTool,
  DrawingLayer,
  EncodedStroke,
  EncodedStrokeSet,
  MapPing,
  MapPingView,
  Point2D,
  RemoteCursorView,
  SketchMsg,
  SketchScheduler,
  SketchSnapshot,
  SketchStoreOptions,
  Stroke,
  UiPing,
  UiPingView,
} from "./core/sketch.ts";

export {
  canCancelUndoVote,
  castUndoVote,
  markTopUndoRevealed,
  pruneUndoVote,
  pushUndoEntry,
  requestUndo,
  startUndoVote,
  summarizeUndoVote,
  undoVoteOutcome,
} from "./core/undo.ts";
export type {
  UndoEntry,
  UndoRequestResult,
  UndoVote,
  UndoVoteOutcome,
  UndoVoteSummary,
} from "./core/undo.ts";

export {
  chooseAnchorSide,
  crossesLineSegment,
  DEFAULT_NOTE_ANGLES,
  distanceToSegment,
  layoutMapLabels,
  layoutMapNotes,
  polylineCrossingsCount,
  polylineRunsOver,
  polylinesCross,
  polylinesRunAlongside,
  radialArcLayout,
  samplePolyline,
  segmentIntersection,
  segmentsCross,
  WEST_NOTE_ANGLES,
} from "./core/geometry.ts";
export type {
  AnchorSideOptions,
  Box2D,
  LayoutMapLabelsOptions,
  LayoutMapNotesOptions,
  MapLabelNode,
  MapLabelPlacement,
  MapLabelSlot,
  MapNoteItem,
  RadialArcOptions,
  SampledPolyline,
} from "./core/geometry.ts";

export { highlightMatches, matchesAllWords, searchChapters, searchWords } from "./core/search.ts";
export type { HighlightRun, SearchableChapter, SearchableSection } from "./core/search.ts";

export {
  createCssTokenBridge,
  cssVar,
  DEFAULT_Z_LAYERS,
  defineTokens,
  inkOn,
  relativeLuminance,
  verifyCssHasTokens,
} from "./core/tokens.ts";
export type {
  CssTokenBridgeVars,
  CssTokenMap,
  CssVarName,
  DefinedTokens,
  TokenEntry,
  TokenNames,
  TokenTree,
  TokenValue,
  TokenVars,
} from "./core/tokens.ts";

export {
  buildPingFeedbackData,
  formatPingFeedbackName,
  normalizePingTokens,
  parsePingTarget,
} from "./core/ping-feedback.ts";
export type {
  ParsedPingTarget,
  PingDomSnapshot,
  PingFeedbackDataInput,
  PingFeedbackNameInput,
} from "./core/ping-feedback.ts";

export { createDebugController, createMemoryDebugStorage } from "./core/debug.ts";
export type {
  CheckpointEntry,
  DebugController,
  DebugControllerConfig,
  DebugStorage,
} from "./core/debug.ts";

export {
  cameraPose3D,
  clamp01,
  createVideoTimeline,
  formatVideoTimecode,
  lerp,
  smoothstep,
  VIDEO_EASINGS,
} from "./core/video-timeline.ts";
export type {
  ActiveVideoCue,
  ActiveVideoSpan,
  CameraChannels,
  CompiledVideoCue,
  CompiledVideoShot,
  CompiledVideoSpan,
  CompiledVideoSuper,
  CompiledVideoTimeline,
  CompiledVideoVoice,
  Vec3Tuple,
  VideoCameraKeyframe,
  VideoCueInput,
  VideoEaseName,
  VideoShotInput,
  VideoSpanInput,
  VideoSuperInput,
  VideoSuperPose,
  VideoTimelineBuilder,
  VideoTimeRef,
  VideoValidateOptions,
  VideoVoiceInput,
} from "./core/video-timeline.ts";

export {
  createAudioRng,
  encodeWav16,
  masterVideoMix,
  midiToHz,
  mixSplicedVoices,
  StereoBus,
  VIDEO_AUDIO_SAMPLE_RATE,
} from "./core/video-audio.ts";
export type {
  DecodedAudioClip,
  MasterVideoMixOptions,
  MixSplicedVoicesOptions,
  RenderedVideoAudio,
  StereoBuffers,
  VideoAudioStems,
  VideoStemToggles,
} from "./core/video-audio.ts";

export {
  buildLobbyRoomInfo,
  capLobbyDrawings,
  DEFAULT_LOBBY_CANVAS,
  DEFAULT_LOBBY_ROOM,
  LOBBY_PLAYER_PALETTE,
  normalizeRoomCode,
  parseLobbyCanvasState,
  parseLobbyRoomInfo,
  resolveLobbyPlayerColor,
  sanitizeLobbyPlayerName,
} from "./core/lobby.ts";
export type {
  LobbyCanvasCapOptions,
  LobbyCanvasState,
  LobbyRoomInfo,
  OpenRoomListing,
} from "./core/lobby.ts";
