import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampVolume,
  classifyIncomingTrack,
  getGalleryGridClass,
  resolveMeetStage,
} from './meetLayout';

describe('Google Meet layout and stream classification helpers', () => {
  it('prioritizes remote screen shares into presentation stage and supports pinning local/remote screens', () => {
    const remoteFirst = resolveMeetStage({
      remoteScreenIds: ['peer-a', 'peer-b'],
      hasLocalScreen: true,
      localUserId: 'me',
      pinnedStageId: null,
      participantIds: ['me', 'peer-a', 'peer-b'],
    });
    assert.deepEqual(remoteFirst, {
      mode: 'presentation',
      stageType: 'remote-screen',
      stageId: 'peer-a',
    });

    const pinnedSecond = resolveMeetStage({
      remoteScreenIds: ['peer-a', 'peer-b'],
      hasLocalScreen: true,
      localUserId: 'me',
      pinnedStageId: 'screen:peer-b',
      participantIds: ['me', 'peer-a', 'peer-b'],
    });
    assert.deepEqual(pinnedSecond, {
      mode: 'presentation',
      stageType: 'remote-screen',
      stageId: 'peer-b',
    });

    const pinnedLocal = resolveMeetStage({
      remoteScreenIds: ['peer-a'],
      hasLocalScreen: true,
      localUserId: 'me',
      pinnedStageId: 'local-screen',
      participantIds: ['me', 'peer-a'],
    });
    assert.deepEqual(pinnedLocal, {
      mode: 'presentation',
      stageType: 'local-screen',
      stageId: 'me',
    });
  });

  it('uses spotlight mode when a participant is pinned without screen sharing, otherwise gallery mode', () => {
    const spotlight = resolveMeetStage({
      remoteScreenIds: [],
      hasLocalScreen: false,
      localUserId: 'me',
      pinnedStageId: 'peer-b',
      participantIds: ['me', 'peer-a', 'peer-b'],
    });
    assert.deepEqual(spotlight, {
      mode: 'spotlight',
      stageType: 'participant',
      stageId: 'peer-b',
    });

    const gallery = resolveMeetStage({
      remoteScreenIds: [],
      hasLocalScreen: false,
      localUserId: 'me',
      pinnedStageId: 'gone-user',
      participantIds: ['me', 'peer-a'],
    });
    assert.deepEqual(gallery, { mode: 'gallery', stageType: null, stageId: null });
  });

  it('selects responsive Google Meet gallery grid classes cleanly', () => {
    assert.match(getGalleryGridClass(1), /grid-cols-1/);
    assert.match(getGalleryGridClass(2), /md:grid-cols-2/);
    assert.match(getGalleryGridClass(4), /grid-cols-2/);
    assert.match(getGalleryGridClass(6), /lg:grid-cols-3/);
    assert.match(getGalleryGridClass(9), /xl:grid-cols-4/);
  });

  it('classifies camera, screen video, screen audio, and mic audio tracks accurately', () => {
    assert.equal(
      classifyIncomingTrack({
        trackKind: 'video',
        streamId: 'cam-1',
        metaKind: 'camera',
        isPeerScreenSharing: true,
      }),
      'camera',
    );
    assert.equal(
      classifyIncomingTrack({
        trackKind: 'audio',
        streamId: 'scr-1',
        knownScreenStreamId: 'scr-1',
      }),
      'screen-audio',
    );
    assert.equal(
      classifyIncomingTrack({
        trackKind: 'video',
        streamId: 'scr-1',
        knownScreenStreamId: 'scr-1',
      }),
      'screen',
    );
    assert.equal(
      classifyIncomingTrack({
        trackKind: 'video',
        streamId: 'unknown-2',
        isPeerScreenSharing: true,
      }),
      'screen',
    );
    assert.equal(
      classifyIncomingTrack({
        trackKind: 'video',
        streamId: 'unknown-cam',
        hasExistingCamera: false,
        isPeerScreenSharing: false,
      }),
      'camera',
    );
    assert.equal(
      classifyIncomingTrack({
        trackKind: 'audio',
        streamId: 'mic-1',
      }),
      'mic-audio',
    );
  });

  it('clamps screen audio volume safely', () => {
    assert.equal(clampVolume(-0.5), 0);
    assert.equal(clampVolume(1.7), 1);
    assert.equal(clampVolume(0.456), 0.46);
    assert.equal(clampVolume(Number.NaN), 1);
  });
});
