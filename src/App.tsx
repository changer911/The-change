import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useRooms } from '@/hooks/useRooms';
import { useSubRooms } from '@/hooks/useSubRooms';
import { useNotifications } from '@/hooks/useNotifications';
import { useCall } from '@/hooks/useCall';
import { useVoiceChannel } from '@/hooks/useVoiceChannel';
import { useFriends } from '@/hooks/useFriends';
import { useDeviceTelemetry } from '@/hooks/useDeviceTelemetry';
import { useAdminAbuse } from '@/hooks/useAdminAbuse';
import { AuthForm } from '@/components/AuthForm';
import { ChatRoom } from '@/components/ChatRoom';
import { RoomIconBar } from '@/components/RoomIconBar';
import { ChannelListPanel } from '@/components/ChannelListPanel';
import { VoiceChannelView } from '@/components/VoiceChannelView';
import { CallUI } from '@/components/CallUI';
import { DMHub } from '@/components/DMHub';
import { ModRoomsModal } from '@/components/ModRoomsModal';
import { ProfileEditor } from '@/components/ProfileEditor';
import { OwnerControlsModal } from '@/components/OwnerControlsModal';
import { GiftDopesModal } from '@/components/GiftDopesModal';
import { DoomsdayIntro } from '@/components/doomsday/DoomsdayIntro';
import { InfinityStonesTrail } from '@/components/doomsday/InfinityStonesTrail';
import { MjolnirLightningStrike } from '@/components/doomsday/MjolnirLightningStrike';
import { DoomEyeBeamStrike } from '@/components/doomsday/DoomEyeBeamStrike';
import { CaptainAmericaShieldRoll } from '@/components/doomsday/CaptainAmericaShieldRoll';
import { EyeOfAgamottoTransition } from '@/components/doomsday/EyeOfAgamottoTransition';
import { DynamicIsland } from '@/components/doomsday/DynamicIsland';
import { AdminAbuseDiscoOverlay } from '@/components/doomsday/AdminAbuseDiscoOverlay';
import {
  DopeGiftCelebration,
  type DopeGiftCelebrationPayload,
} from '@/components/doomsday/DopeGiftCelebration';
import { LiquidGlassEngine } from '@/components/LiquidGlassEngine';
import { DOOMSDAY_CURSOR_URL, DOOMSDAY_POINTER_URL } from '@/lib/dopesStore';
import { fetchMixedShortsPoolClient } from '@/lib/youtubeShorts';
import { partyAudio } from '@/lib/partyAudio';
import { supabase } from '@/lib/supabase';
import { canModerateChat, isOwnerProfile } from '@/lib/roles';
import { displayName, type SubRoom, type PresenceUser, type Room } from '@/lib/types';

function App() {
  const {
    session,
    profile,
    loading,
    ownerNeedsClaim,
    signIn,
    signUp,
    signInWithGoogle,
    claimOwnerAccess,
    signInById,
    signOut,
    uploadAvatar,
    changeUsername,
    changePassword,
    changePasswordWithCurrent,
    changeDisplayName,
    updateProfile,
    updateBannerDesign,
    updateBgDesign,
    recordMessageSentForDopes,
    buyOrToggleDesign,
    giftDopes,
    setUserRole,
    fetchAllProfiles,
  } = useAuth();
  const [storeOpen, setStoreOpen] = useState(false);
  const [shortsOpen, setShortsOpen] = useState(false);
  const rooms = useRooms(profile);
  const subRooms = useSubRooms(rooms.activeRoom);
  const notifications = useNotifications(
    profile?.id ?? null,
    rooms.activeRoom?.id ?? null,
    subRooms.activeSubRoomId,
    storeOpen || shortsOpen,
  );
  const voiceChannel = useVoiceChannel({
    profileId: profile?.id ?? null,
    profileName: profile?.username ?? '',
    profileAvatar: profile?.avatar_url ?? null,
  });
  const call = useCall({
    profileId: profile?.id ?? null,
    profileName: profile?.username ?? '',
    profileAvatar: profile?.avatar_url ?? null,
    isDnd: notifications.isDnd,
    voice: voiceChannel,
  });
  const friends = useFriends(profile?.id ?? null);
  const telemetry = useDeviceTelemetry();
  const adminAbuse = useAdminAbuse(Boolean(profile));

  const [voiceRecordingState, setVoiceRecordingState] = useState<{
    recording: boolean;
    duration: number;
  }>({ recording: false, duration: 0 });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dmHubOpen, setDmHubOpen] = useState(false);
  const [modRoomsOpen, setModRoomsOpen] = useState(false);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [ownerControlsOpen, setOwnerControlsOpen] = useState(false);
  const [giftDopesOpen, setGiftDopesOpen] = useState(false);
  const [giftRecipientId, setGiftRecipientId] = useState<string | null>(null);
  const [onlineUsers] = useState<PresenceUser[]>([]);

  // First load goes straight to Sign In / Create Account; users can replay intro anytime via button
  const [showIntro, setShowIntro] = useState<boolean>(false);
  const [initialShortVideoId, setInitialShortVideoId] = useState<string | null>(null);
  const [hammerEnabled, setHammerEnabled] = useState(true);
  const [hammerStrikeId, setHammerStrikeId] = useState(0);
  const [doomDeleteStrikeId, setDoomDeleteStrikeId] = useState(0);
  const [doomShaking, setDoomShaking] = useState(false);
  const [shieldRollId, setShieldRollId] = useState(0);
  const [timeStoneTransition, setTimeStoneTransition] = useState<{
    key: number;
    roomLabel: string;
  } | null>(null);
  const [dopeRewardBanner, setDopeRewardBanner] = useState<string | null>(null);
  const [dopeGiftCelebration, setDopeGiftCelebration] =
    useState<DopeGiftCelebrationPayload | null>(null);

  const rewardTimeoutRef = useRef<number | null>(null);
  const shakeTimeoutRef = useRef<number | null>(null);
  const giftCelebrationTimeoutRef = useRef<number | null>(null);
  const giftChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const isOwnerUser = isOwnerProfile(profile);
  const canModerateUser = canModerateChat(profile);
  const disableDoomsdayAnimations = Boolean(profile?.disable_doomsday_animations);

  useEffect(() => {
    if (!profile) return;
    void fetchMixedShortsPoolClient().catch(() => {
      // Ignore silent background prefetch errors; ShortsFeedView will retry if opened
    });
  }, [profile]);

  const showGiftCelebration = useCallback((payload: DopeGiftCelebrationPayload) => {
    setDopeGiftCelebration(payload);
    partyAudio.unlock();
    partyAudio.playDopeGiftChime();
    if (giftCelebrationTimeoutRef.current) {
      window.clearTimeout(giftCelebrationTimeoutRef.current);
    }
    giftCelebrationTimeoutRef.current = window.setTimeout(() => {
      setDopeGiftCelebration(null);
    }, 5000);
  }, []);

  useEffect(() => {
    const uid = profile?.id;
    if (!uid) {
      giftChannelRef.current = null;
      return;
    }

    const triggerFromGiftRow = async (giftRow: {
      id?: string;
      sender_id?: string;
      recipient_id?: string;
      amount?: number;
    }) => {
      if (giftRow.recipient_id !== uid || !giftRow.amount) return;
      let senderName = 'A friend';
      let senderIsOwner = false;
      if (giftRow.sender_id) {
        const { data: senderProf } = await supabase
          .from('profiles')
          .select('username, display_name, is_permanent_owner')
          .eq('id', giftRow.sender_id)
          .maybeSingle();
        if (senderProf) {
          senderName = displayName(senderProf as { username: string; display_name: string | null });
          senderIsOwner = isOwnerProfile(
            senderProf as { username: string; is_permanent_owner?: boolean },
          );
        }
      }
      showGiftCelebration({
        id: giftRow.id || String(Date.now()),
        senderName,
        senderIsOwner,
        amount: giftRow.amount,
      });
    };

    const dbCh = supabase
      .channel(`dope-gifts-${uid}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'dope_gifts', filter: `recipient_id=eq.${uid}` },
        (payload) => {
          void triggerFromGiftRow(
            payload.new as { id?: string; sender_id?: string; recipient_id?: string; amount?: number },
          );
        },
      )
      .subscribe();

    const fxCh = supabase
      .channel('dope-gift-fx')
      .on('broadcast', { event: 'gift_received' }, ({ payload }) => {
        const p = payload as (DopeGiftCelebrationPayload & { recipientId?: string }) | null;
        if (!p || p.recipientId !== uid) return;
        showGiftCelebration({
          id: p.id,
          senderName: p.senderName,
          senderIsOwner: p.senderIsOwner,
          amount: p.amount,
        });
      })
      .subscribe();

    giftChannelRef.current = fxCh;

    return () => {
      supabase.removeChannel(dbCh);
      supabase.removeChannel(fxCh);
      if (giftChannelRef.current === fxCh) {
        giftChannelRef.current = null;
      }
    };
  }, [profile?.id, showGiftCelebration]);

  const handleGiftDopesWithCelebration = useCallback(
    async (recipientId: string, amount: number) => {
      const res = await giftDopes(recipientId, amount);
      if (res.ok && profile) {
        void giftChannelRef.current?.send({
          type: 'broadcast',
          event: 'gift_received',
          payload: {
            id: globalThis.crypto.randomUUID(),
            recipientId,
            senderName: displayName(profile),
            senderIsOwner: isOwnerProfile(profile),
            amount: Math.floor(Number(amount)),
          },
        });
      }
      return res;
    },
    [giftDopes, profile],
  );

  const triggerMjolnir = useCallback(() => {
    if (!hammerEnabled || disableDoomsdayAnimations) return;
    setHammerStrikeId((n) => n + 1);
  }, [hammerEnabled, disableDoomsdayAnimations]);

  const triggerDoomDelete = useCallback(() => {
    if (disableDoomsdayAnimations) return;
    setDoomDeleteStrikeId((n) => n + 1);
    setDoomShaking(true);
    if (shakeTimeoutRef.current) window.clearTimeout(shakeTimeoutRef.current);
    shakeTimeoutRef.current = window.setTimeout(() => {
      setDoomShaking(false);
    }, 520);
  }, [disableDoomsdayAnimations]);

  const triggerShieldRoll = useCallback(() => {
    if (disableDoomsdayAnimations) return;
    setShieldRollId((n) => n + 1);
  }, [disableDoomsdayAnimations]);

  const triggerAgamotto = useCallback((roomLabel: string) => {
    if (disableDoomsdayAnimations) return;
    setTimeStoneTransition({ key: Date.now(), roomLabel });
  }, [disableDoomsdayAnimations]);

  const handleMessageSentForDopes = useCallback(async () => {
    const result = await recordMessageSentForDopes();
    if (result.earnedBonus) {
      setDopeRewardBanner(
        `Milestone reached (${result.nextCount} messages)! +10 Dopes earned!`,
      );
      if (rewardTimeoutRef.current) window.clearTimeout(rewardTimeoutRef.current);
      rewardTimeoutRef.current = window.setTimeout(() => {
        setDopeRewardBanner(null);
      }, 4500);
    }
  }, [recordMessageSentForDopes]);

  const handleSelectRoom = useCallback(
    (room: Room) => {
      const wasOverlay = storeOpen || shortsOpen;
      setStoreOpen(false);
      setShortsOpen(false);
      if (rooms.activeRoom?.id !== room.id || wasOverlay) {
        triggerAgamotto(room.name);
      }
      rooms.selectRoom(room);
      notifications.markRoomRead(room.id);
    },
    [rooms, notifications, storeOpen, shortsOpen, triggerAgamotto],
  );

  const handleSelectSubRoom = useCallback(
    (id: string) => {
      const wasOverlay = storeOpen || shortsOpen;
      setStoreOpen(false);
      setShortsOpen(false);
      const target = subRooms.subRooms.find((sr) => sr.id === id);
      if (subRooms.activeSubRoomId !== id || wasOverlay) {
        triggerAgamotto(target?.name ?? 'channel');
      }
      subRooms.setActiveSubRoomId(id);
    },
    [subRooms, storeOpen, shortsOpen, triggerAgamotto],
  );

  const handleOpenStore = useCallback(() => {
    if (!storeOpen) {
      triggerAgamotto('Dopes Store');
    }
    setShortsOpen(false);
    setStoreOpen(true);
    setSidebarOpen(false);
  }, [storeOpen, triggerAgamotto]);

  const handleCloseStore = useCallback(() => {
    if (storeOpen) {
      triggerAgamotto(rooms.activeRoom?.name ?? 'Chat');
    }
    setStoreOpen(false);
  }, [storeOpen, rooms.activeRoom?.name, triggerAgamotto]);

  const handleOpenShorts = useCallback(
    (videoId?: string) => {
      if (!shortsOpen) {
        triggerAgamotto('YT Shorts');
      }
      if (videoId) {
        setInitialShortVideoId(videoId);
      }
      setStoreOpen(false);
      setShortsOpen(true);
      setSidebarOpen(false);
    },
    [shortsOpen, triggerAgamotto],
  );

  const handleCloseShorts = useCallback(() => {
    if (shortsOpen) {
      triggerAgamotto(rooms.activeRoom?.name ?? 'Chat');
    }
    setShortsOpen(false);
  }, [shortsOpen, rooms.activeRoom?.name, triggerAgamotto]);

  const handleNavigateToSharedTarget = useCallback(
    (targetRoom: Room, targetSubRoomId: string | null) => {
      setStoreOpen(false);
      setShortsOpen(false);
      triggerAgamotto(targetRoom.name);
      rooms.selectRoom(targetRoom);
      if (targetSubRoomId && rooms.activeRoom?.id === targetRoom.id) {
        subRooms.setActiveSubRoomId(targetSubRoomId);
      }
      notifications.markRoomRead(targetRoom.id);
    },
    [rooms, subRooms, notifications, triggerAgamotto],
  );

  const handleOpenIncomingRoom = useCallback(
    (roomId: string, subRoomId?: string | null) => {
      const target =
        rooms.rooms.find((r) => r.id === roomId) ||
        rooms.personalRooms.find((r) => r.id === roomId);
      if (!target) return;
      handleSelectRoom(target);
      if (subRoomId) {
        subRooms.setActiveSubRoomId(subRoomId);
      }
    },
    [rooms.rooms, rooms.personalRooms, handleSelectRoom, subRooms],
  );

  const handleVoiceRecordingChange = useCallback((recording: boolean, duration: number) => {
    setVoiceRecordingState({ recording, duration });
  }, []);

  const activeRoom = rooms.activeRoom;
  const isDM = activeRoom?.dm_participant_a !== null && activeRoom?.dm_participant_a !== undefined;
  const activeSubRoom: SubRoom | undefined = subRooms.subRooms.find((sr) => sr.id === subRooms.activeSubRoomId);
  const isVoiceActive = activeSubRoom?.type === 'voice' && !isDM && !storeOpen && !shortsOpen;

  const visibleSidebarRooms =
    activeRoom && !rooms.personalRooms.some((r) => r.id === activeRoom.id)
      ? [...rooms.personalRooms, activeRoom]
      : rooms.personalRooms;

  return (
    <div
      className={`min-h-screen h-screen relative overflow-hidden flex flex-col doomsday-cursor ${
        doomShaking && !disableDoomsdayAnimations ? 'animate-doom-screen-shake' : ''
      } ${disableDoomsdayAnimations ? 'no-doomsday-animations' : ''} ${
        adminAbuse.status.phase === 'active' ? 'admin-abuse-active' : ''
      }`}
      style={{
        backgroundColor: '#04120a',
        backgroundImage: `
          radial-gradient(ellipse 85% 65% at 14% 14%, rgba(48, 176, 82, 0.30), transparent 60%),
          radial-gradient(ellipse 68% 58% at 88% 18%, rgba(34, 197, 94, 0.22), transparent 56%),
          radial-gradient(ellipse 65% 55% at 86% 86%, rgba(168, 85, 247, 0.14), transparent 60%),
          radial-gradient(ellipse 60% 52% at 12% 88%, rgba(16, 185, 129, 0.16), transparent 58%),
          radial-gradient(ellipse 78% 62% at 54% 94%, rgba(156, 252, 51, 0.16), transparent 60%),
          repeating-linear-gradient(125deg, rgba(72, 192, 120, 0.05) 0px, rgba(168, 85, 247, 0.03) 1px, transparent 1px, transparent 42px)
        `,
        color: '#eef5ec',
      }}
    >
      {/* Reference Doomsday 3D Avengers "A" Cursor */}
      <style>{`
        .doomsday-cursor, .doomsday-cursor * {
          cursor: ${DOOMSDAY_CURSOR_URL} !important;
        }
        .doomsday-cursor button,
        .doomsday-cursor a,
        .doomsday-cursor [role="button"] {
          cursor: ${DOOMSDAY_POINTER_URL} !important;
        }
      `}</style>

      {/* Shared SVG convex edge refraction filter + optical gleam engine */}
      <LiquidGlassEngine />

      {/* Tumbling Infinity Stones cursor trail */}
      {!disableDoomsdayAnimations && <InfinityStonesTrail />}

      {/* Four Marvel chat-triggered animations */}
      {!disableDoomsdayAnimations && hammerStrikeId > 0 && (
        <MjolnirLightningStrike
          key={`mjolnir-${hammerStrikeId}`}
          onComplete={() => setHammerStrikeId(0)}
        />
      )}
      {!disableDoomsdayAnimations && doomDeleteStrikeId > 0 && (
        <DoomEyeBeamStrike
          key={`doom-${doomDeleteStrikeId}`}
          onComplete={() => setDoomDeleteStrikeId(0)}
        />
      )}
      {!disableDoomsdayAnimations && shieldRollId > 0 && (
        <CaptainAmericaShieldRoll
          key={`shield-${shieldRollId}`}
          onComplete={() => setShieldRollId(0)}
        />
      )}
      {!disableDoomsdayAnimations && timeStoneTransition && (
        <EyeOfAgamottoTransition
          key={`agamotto-${timeStoneTransition.key}`}
          roomName={timeStoneTransition.roomLabel}
          onComplete={() => setTimeStoneTransition(null)}
        />
      )}

      {/* Full-screen Avengers: Doomsday Intro */}
      {showIntro && (
        <DoomsdayIntro
          onEnter={() => setShowIntro(false)}
          disableAnimations={disableDoomsdayAnimations}
        />
      )}

      {loading || (session && !profile) ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#9CFC33]" />
        </div>
      ) : !session || !profile ? (
        <AuthForm
          onSignIn={signIn}
          onSignUp={signUp}
          onSignInById={signInById}
          onSignInWithGoogle={signInWithGoogle}
          onClaimOwner={claimOwnerAccess}
          ownerNeedsClaim={ownerNeedsClaim}
        />
      ) : (
        <div className="flex-1 flex min-h-0 min-w-0 relative p-0 md:p-3 gap-0 md:gap-3">
          {!showIntro && (
            <AdminAbuseDiscoOverlay
              status={adminAbuse.status}
              currentBroadcast={adminAbuse.currentBroadcast}
              isOwner={isOwnerUser}
              onStopAbuse={adminAbuse.stopAdminAbuse}
            />
          )}

          <RoomIconBar
            rooms={visibleSidebarRooms.filter((r) => r.dm_participant_a === null)}
            activeRoom={activeRoom && !isDM && !storeOpen && !shortsOpen ? activeRoom : null}
            dmActive={isDM && !storeOpen && !shortsOpen}
            storeOpen={storeOpen}
            shortsOpen={shortsOpen}
            profile={profile}
            isOwnerUser={isOwnerUser}
            allRoomsCount={rooms.rooms.length}
            pendingRequests={friends.incomingRequests.length}
            adminAbuseActive={adminAbuse.status.phase === 'active'}
            onSelectRoom={handleSelectRoom}
            onOpenDMHub={() => setDmHubOpen(true)}
            onOpenStore={handleOpenStore}
            onOpenShorts={() => handleOpenShorts()}
            onOpenProfile={() => setProfileEditorOpen(true)}
            onOpenNotifications={() => setDmHubOpen(true)}
            onOpenModRooms={() => setModRoomsOpen(true)}
            onOpenOwnerControls={() => setOwnerControlsOpen(true)}
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />

          <ChannelListPanel
            profile={profile}
            isOwnerUser={isOwnerUser}
            rooms={visibleSidebarRooms}
            activeRoom={activeRoom}
            subRooms={subRooms.subRooms}
            activeSubRoomId={subRooms.activeSubRoomId}
            storeOpen={storeOpen}
            shortsOpen={shortsOpen}
            onOpenStore={handleOpenStore}
            onOpenShorts={() => handleOpenShorts()}
            onSelectSubRoom={handleSelectSubRoom}
            onCreateSubRoom={subRooms.createSubRoom}
            onRenameSubRoom={subRooms.renameSubRoom}
            onDeleteSubRoom={subRooms.deleteSubRoom}
            invites={rooms.invites}
            onlineUsers={onlineUsers}
            voiceOccupancy={voiceChannel.occupancy}
            unread={notifications.unread}
            status={notifications.status}
            isDnd={notifications.isDnd}
            soundEnabled={notifications.soundEnabled}
            onToggleDnd={notifications.toggleDnd}
            onToggleSound={notifications.toggleSound}
            onSelectRoom={handleSelectRoom}
            onBackToIcons={() => setSidebarOpen(true)}
            onCreateRoom={rooms.createRoom}
            onJoinByCode={rooms.joinRoomByCode}
            onAcceptInvite={rooms.acceptInvite}
            onDeclineInvite={rooms.declineInvite}
            onSendInvite={rooms.sendInvite}
            onStartDM={rooms.startDM}
            onDeleteRoom={rooms.deleteRoom}
            onUploadAvatar={uploadAvatar}
            onChangeUsername={changeUsername}
            onChangePassword={changePassword}
            onChangeDisplayName={changeDisplayName}
            onStartCall={call.startCall}
            onOpenProfileEditor={() => setProfileEditorOpen(true)}
            allRoomsCount={rooms.rooms.length}
            onOpenModRooms={() => setModRoomsOpen(true)}
            onOpenOwnerControls={() => setOwnerControlsOpen(true)}
            onOpenGiftDopes={() => {
              setGiftRecipientId(null);
              setGiftDopesOpen(true);
            }}
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />

          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {!showIntro && (
              <DynamicIsland
                islandThemeId={profile.equipped_island_id}
                profile={profile}
                adminAbuseStatus={adminAbuse.status}
                isDnd={notifications.isDnd}
                onToggleDnd={notifications.toggleDnd}
                incomingMessage={notifications.latestIncomingMessage}
                onOpenIncomingRoom={handleOpenIncomingRoom}
                onDismissIncomingMessage={notifications.dismissIncomingMessage}
                voiceRecording={voiceRecordingState}
                callState={call.callState}
                callInfo={call.callInfo}
                callDuration={call.callDuration}
                callMuted={voiceChannel.muted}
                callCameraEnabled={voiceChannel.cameraEnabled}
                screenSharing={voiceChannel.screenSharing}
                onAcceptCall={() => call.acceptCall()}
                onRejectCall={call.rejectCall}
                onEndCall={call.endCall}
                onToggleCallMute={voiceChannel.toggleMute}
                onToggleCallCamera={voiceChannel.toggleCamera}
                onToggleScreenShare={voiceChannel.toggleScreenShare}
                onExpandCall={() => call.setCallExpanded(true)}
                voiceChannelConnected={voiceChannel.connected && call.callState === 'idle'}
                voiceChannelName={
                  subRooms.subRooms.find((sr) => sr.id === voiceChannel.channelId)?.name ??
                  activeSubRoom?.name ??
                  'Voice Channel'
                }
                voiceChannelParticipants={voiceChannel.participants.length}
                voiceChannelDuration={voiceChannel.voiceDuration}
                onLeaveVoiceChannel={voiceChannel.leaveVoice}
                onOpenVoiceChannel={() => {
                  if (voiceChannel.channelId) {
                    setStoreOpen(false);
                    setShortsOpen(false);
                    subRooms.setActiveSubRoomId(voiceChannel.channelId);
                  }
                }}
                now={telemetry.now}
                battery={telemetry.battery}
                chargingNoticeActive={telemetry.chargingNoticeActive}
              />
            )}

            <div className="flex-1 flex min-w-0 min-h-0">
              {activeRoom || storeOpen || shortsOpen ? (
                isVoiceActive && activeRoom && activeSubRoom ? (
                  <VoiceChannelView
                    channelName={activeSubRoom.name}
                    roomName={activeRoom.name}
                    localUserId={profile.id}
                    connected={voiceChannel.connected}
                    connecting={voiceChannel.connecting}
                    participants={voiceChannel.participants}
                    muted={voiceChannel.muted}
                    cameraEnabled={voiceChannel.cameraEnabled}
                    error={voiceChannel.error}
                    screenSharing={voiceChannel.screenSharing}
                    localCameraStream={voiceChannel.localCameraStream}
                    localScreenStream={voiceChannel.localScreenStream}
                    localScreenHasAudio={voiceChannel.localScreenHasAudio}
                    remoteScreens={voiceChannel.remoteScreens}
                    remoteScreenAudioIds={voiceChannel.remoteScreenAudioIds}
                    remoteCameras={voiceChannel.remoteCameras}
                    screenAudioVolume={voiceChannel.screenAudioVolume}
                    screenAudioMuted={voiceChannel.screenAudioMuted}
                    onSetScreenAudioVolume={voiceChannel.setScreenAudioVolume}
                    onToggleScreenAudioMute={voiceChannel.toggleScreenAudioMute}
                    onJoin={(options) =>
                      voiceChannel.joinVoice(activeSubRoom.id, {
                        ...options,
                        allowListenOnlyFallback: true,
                      })
                    }
                    onLeave={voiceChannel.leaveVoice}
                    onToggleMute={voiceChannel.toggleMute}
                    onToggleCamera={voiceChannel.toggleCamera}
                    onToggleScreenShare={voiceChannel.toggleScreenShare}
                    onClearError={voiceChannel.clearError}
                  />
                ) : activeRoom ? (
                  <ChatRoom
                    profile={profile}
                    room={activeRoom}
                    allRooms={rooms.personalRooms}
                    friends={friends.friends}
                    subRoomId={isDM ? null : subRooms.activeSubRoomId}
                    activeSubRoomName={activeSubRoom?.name ?? null}
                    isOwnerUser={isOwnerUser}
                    canModerateUser={canModerateUser}
                    storeOpen={storeOpen}
                    shortsOpen={shortsOpen}
                    initialShortVideoId={initialShortVideoId}
                    onClearInitialShortVideo={() => setInitialShortVideoId(null)}
                    hammerEnabled={hammerEnabled}
                    dopeRewardBanner={dopeRewardBanner}
                    onToggleHammer={() => setHammerEnabled((v) => !v)}
                    onReplayIntro={() => setShowIntro(true)}
                    onOpenStore={handleOpenStore}
                    onCloseStore={handleCloseStore}
                    onOpenShorts={handleOpenShorts}
                    onCloseShorts={handleCloseShorts}
                    onNavigateToSharedTarget={handleNavigateToSharedTarget}
                    onBuyOrToggleDesign={buyOrToggleDesign}
                    onTriggerMjolnir={triggerMjolnir}
                    onTriggerDoomDelete={triggerDoomDelete}
                    onTriggerShieldRoll={triggerShieldRoll}
                    onMessageSentForDopes={handleMessageSentForDopes}
                    onSignOut={signOut}
                    onToggleSidebar={() => setSidebarOpen((v) => !v)}
                    onStartDM={rooms.startDM}
                    onRoomRead={notifications.markRoomRead}
                    onStartCall={call.startCall}
                    onJoinByCode={rooms.joinRoomByCode}
                    onRenameRoom={rooms.renameRoom}
                    onUpdateServerIcon={rooms.updateServerIcon}
                    onOpenProfileEditor={() => setProfileEditorOpen(true)}
                    onOpenGiftDopes={(targetId) => {
                      setGiftRecipientId(targetId ?? null);
                      setGiftDopesOpen(true);
                    }}
                    onUpdateBgDesign={updateBgDesign}
                    onVoiceRecordingChange={handleVoiceRecordingChange}
                  />
                ) : null
              ) : (
                <div className="flex-1 flex items-center justify-center rounded-none md:rounded-2xl border border-[#309C48]/30 bg-[#0b1811]/85 backdrop-blur-md">
                  <p className="text-[#8fb889] text-sm">Select a server or create one to start chatting.</p>
                </div>
              )}
            </div>
          </div>

          <DMHub
            open={dmHubOpen}
            onClose={() => setDmHubOpen(false)}
            profile={profile}
            rooms={rooms.personalRooms}
            friends={friends.friends}
            incomingRequests={friends.incomingRequests}
            outgoingRequests={friends.outgoingRequests}
            onSendFriendRequest={friends.sendRequest}
            onAcceptFriendRequest={friends.acceptRequest}
            onDeclineFriendRequest={friends.declineRequest}
            onRemoveFriend={friends.removeFriend}
            onSearchUsers={friends.searchUsers}
            isFriend={friends.isFriend}
            hasIncomingFrom={friends.hasIncomingFrom}
            hasOutgoingTo={friends.hasOutgoingTo}
            onStartDM={rooms.startDM}
            onSelectRoom={handleSelectRoom}
            onStartCall={call.startCall}
          />

          <ModRoomsModal
            open={isOwnerUser && modRoomsOpen}
            onClose={() => setModRoomsOpen(false)}
            currentProfile={profile}
            rooms={rooms.rooms}
            joinedRoomIds={rooms.joinedRoomIds}
            activeRoomId={activeRoom?.id ?? null}
            onSelectRoom={handleSelectRoom}
            onDeleteRoom={rooms.deleteRoom}
            onDeleteAllCreatedRooms={rooms.deleteAllCreatedRooms}
          />

          <OwnerControlsModal
            open={isOwnerUser && ownerControlsOpen}
            onClose={() => setOwnerControlsOpen(false)}
            currentProfile={profile}
            adminAbuseStatus={adminAbuse.status}
            onScheduleAdminAbuse={adminAbuse.scheduleAdminAbuse}
            onStopAdminAbuse={adminAbuse.stopAdminAbuse}
            onSendBroadcast={adminAbuse.sendBroadcast}
            onClearBroadcast={adminAbuse.clearBroadcast}
            onFetchUsers={fetchAllProfiles}
            onSetUserRole={setUserRole}
          />

          <GiftDopesModal
            open={giftDopesOpen}
            onClose={() => {
              setGiftDopesOpen(false);
              setGiftRecipientId(null);
            }}
            currentProfile={profile}
            initialRecipientId={giftRecipientId}
            onFetchUsers={fetchAllProfiles}
            onGiftDopes={handleGiftDopesWithCelebration}
          />

          <DopeGiftCelebration
            gift={dopeGiftCelebration}
            onDismiss={() => setDopeGiftCelebration(null)}
          />

          <ProfileEditor
            open={profileEditorOpen}
            onClose={() => setProfileEditorOpen(false)}
            profile={profile}
            onUploadAvatar={uploadAvatar}
            onUpdateBannerDesign={updateBannerDesign}
            onUpdateBgDesign={updateBgDesign}
            onUpdateProfile={updateProfile}
            onChangePassword={changePasswordWithCurrent}
          />

          <CallUI
            callState={call.callState}
            callInfo={call.callInfo}
            callExpanded={call.callExpanded}
            muted={voiceChannel.muted}
            cameraEnabled={voiceChannel.cameraEnabled}
            callDuration={call.callDuration}
            callError={call.callError}
            screenSharing={voiceChannel.screenSharing}
            localCameraStream={voiceChannel.localCameraStream}
            localScreenStream={voiceChannel.localScreenStream}
            localScreenHasAudio={voiceChannel.localScreenHasAudio}
            remoteScreens={voiceChannel.remoteScreens}
            remoteScreenAudioIds={voiceChannel.remoteScreenAudioIds}
            remoteCameras={voiceChannel.remoteCameras}
            screenAudioVolume={voiceChannel.screenAudioVolume}
            screenAudioMuted={voiceChannel.screenAudioMuted}
            onSetScreenAudioVolume={voiceChannel.setScreenAudioVolume}
            onToggleScreenAudioMute={voiceChannel.toggleScreenAudioMute}
            onAccept={call.acceptCall}
            onReject={call.rejectCall}
            onEnd={call.endCall}
            onToggleMute={voiceChannel.toggleMute}
            onToggleCamera={voiceChannel.toggleCamera}
            onToggleScreenShare={voiceChannel.toggleScreenShare}
            onSetExpanded={call.setCallExpanded}
            onClearError={call.clearCallError}
          />
        </div>
      )}
    </div>
  );
}

export default App;
