export type VideoStreamKind = 'camera' | 'screen' | 'screen-audio';

export type MeetLayoutMode = 'presentation' | 'spotlight' | 'gallery';

export interface MeetStageSelection {
  mode: MeetLayoutMode;
  stageType: 'remote-screen' | 'local-screen' | 'participant' | null;
  stageId: string | null;
}

export interface ResolveMeetStageInput {
  remoteScreenIds: string[];
  hasLocalScreen: boolean;
  localUserId: string | null;
  pinnedStageId: string | null;
  participantIds: string[];
}

export function resolveMeetStage(input: ResolveMeetStageInput): MeetStageSelection {
  const { remoteScreenIds, hasLocalScreen, localUserId, pinnedStageId, participantIds } = input;

  const hasAnyScreen = remoteScreenIds.length > 0 || hasLocalScreen;
  if (hasAnyScreen) {
    if (pinnedStageId) {
      if (pinnedStageId === 'local-screen' && hasLocalScreen) {
        return { mode: 'presentation', stageType: 'local-screen', stageId: localUserId ?? 'local' };
      }
      if (pinnedStageId.startsWith('screen:')) {
        const peerId = pinnedStageId.slice('screen:'.length);
        if (remoteScreenIds.includes(peerId)) {
          return { mode: 'presentation', stageType: 'remote-screen', stageId: peerId };
        }
      }
      if (remoteScreenIds.includes(pinnedStageId)) {
        return { mode: 'presentation', stageType: 'remote-screen', stageId: pinnedStageId };
      }
    }
    if (remoteScreenIds.length > 0) {
      return { mode: 'presentation', stageType: 'remote-screen', stageId: remoteScreenIds[0] };
    }
    return { mode: 'presentation', stageType: 'local-screen', stageId: localUserId ?? 'local' };
  }

  if (pinnedStageId && participantIds.includes(pinnedStageId)) {
    return { mode: 'spotlight', stageType: 'participant', stageId: pinnedStageId };
  }

  return { mode: 'gallery', stageType: null, stageId: null };
}

export function getGalleryGridClass(count: number): string {
  if (count <= 1) return 'grid-cols-1 max-w-3xl';
  if (count === 2) return 'grid-cols-1 md:grid-cols-2 max-w-5xl';
  if (count <= 4) return 'grid-cols-2 max-w-5xl';
  if (count <= 6) return 'grid-cols-2 lg:grid-cols-3 max-w-6xl';
  return 'grid-cols-2 md:grid-cols-3 xl:grid-cols-4 max-w-7xl';
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 1;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return Math.round(value * 100) / 100;
}

export function classifyIncomingTrack(params: {
  trackKind: string;
  streamId: string;
  metaKind?: VideoStreamKind;
  knownCameraStreamId?: string;
  knownScreenStreamId?: string;
  hasExistingCamera?: boolean;
  isPeerScreenSharing?: boolean;
}): VideoStreamKind | 'mic-audio' {
  const {
    trackKind,
    streamId,
    metaKind,
    knownCameraStreamId,
    knownScreenStreamId,
    hasExistingCamera,
    isPeerScreenSharing,
  } = params;

  if (metaKind) return metaKind;
  if (streamId && knownScreenStreamId && streamId === knownScreenStreamId) {
    return trackKind === 'audio' ? 'screen-audio' : 'screen';
  }
  if (streamId && knownCameraStreamId && streamId === knownCameraStreamId) {
    return trackKind === 'audio' ? 'mic-audio' : 'camera';
  }
  if (trackKind === 'video') {
    if (isPeerScreenSharing || hasExistingCamera) {
      return 'screen';
    }
    return 'camera';
  }
  return 'mic-audio';
}
