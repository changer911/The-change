import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useRooms } from '@/hooks/useRooms';
import { useSubRooms } from '@/hooks/useSubRooms';
import { useNotifications } from '@/hooks/useNotifications';
import { useCall } from '@/hooks/useCall';
import { useVoiceChannel } from '@/hooks/useVoiceChannel';
import { useFriends } from '@/hooks/useFriends';
import { AuthForm } from '@/components/AuthForm';
import { ChatRoom } from '@/components/ChatRoom';
import { RoomIconBar } from '@/components/RoomIconBar';
import { ChannelListPanel } from '@/components/ChannelListPanel';
import { VoiceChannelView } from '@/components/VoiceChannelView';
import { CallUI } from '@/components/CallUI';
import { DMHub } from '@/components/DMHub';
import { ProfileEditor } from '@/components/ProfileEditor';
import { isModerator } from '@/lib/types';
import type { SubRoom, PresenceUser } from '@/lib/types';

function App() {
  const { session, profile, loading, signIn, signUp, signInById, signOut, uploadAvatar, changeUsername, changePassword, changeDisplayName, updateStatus, updateProfile, updateBannerDesign, updateBgDesign } = useAuth();
  const rooms = useRooms(profile);
  const notifications = useNotifications(profile?.id ?? null, rooms.activeRoom?.id ?? null);
  const subRooms = useSubRooms(rooms.activeRoom);
  const voiceChannel = useVoiceChannel({
    profileId: profile?.id ?? null,
    profileName: profile?.username ?? '',
    profileAvatar: profile?.avatar_url ?? null,
  });
  const call = useCall({
    profileId: profile?.id ?? null,
    profileName: profile?.username ?? '',
    isDnd: notifications.isDnd,
    voice: voiceChannel,
  });
  const friends = useFriends(profile?.id ?? null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dmHubOpen, setDmHubOpen] = useState(false);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<PresenceUser[]>([]);

  const activeRoom = rooms.activeRoom;
  const isDM = activeRoom?.dm_participant_a !== null && activeRoom?.dm_participant_a !== undefined;
  const activeSubRoom: SubRoom | undefined = subRooms.subRooms.find((sr) => sr.id === subRooms.activeSubRoomId);
  const isVoiceActive = activeSubRoom?.type === 'voice' && !isDM;

  if (loading || (session && !profile)) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
      </div>
    );
  }

  if (!session || !profile) {
    return <AuthForm onSignIn={signIn} onSignUp={signUp} onSignInById={signInById} />;
  }

  const isOwnerUser = isModerator(profile.username);

  return (
    <div className="h-screen flex bg-slate-900 overflow-hidden">
      <RoomIconBar
        rooms={rooms.rooms.filter((r) => r.dm_participant_a === null)}
        activeRoom={activeRoom && !isDM ? activeRoom : null}
        dmActive={isDM}
        profile={profile}
        pendingRequests={friends.incomingRequests.length}
        onSelectRoom={(room) => {
          rooms.selectRoom(room);
          notifications.markRoomRead(room.id);
        }}
        onCreateRoom={() => setSidebarOpen(true)}
        onOpenDMHub={() => setDmHubOpen(true)}
        onOpenProfile={() => setProfileEditorOpen(true)}
        onOpenNotifications={() => setDmHubOpen(true)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <ChannelListPanel
        profile={profile}
        isOwnerUser={isOwnerUser}
        rooms={rooms.rooms}
        activeRoom={activeRoom}
        subRooms={subRooms.subRooms}
        activeSubRoomId={subRooms.activeSubRoomId}
        onSelectSubRoom={(id) => subRooms.setActiveSubRoomId(id)}
        onCreateSubRoom={subRooms.createSubRoom}
        onRenameSubRoom={subRooms.renameSubRoom}
        onDeleteSubRoom={subRooms.deleteSubRoom}
        invites={rooms.invites}
        onlineUsers={onlineUsers}
        voiceOccupancy={voiceChannel.occupancy}
        unread={notifications.unread}
        status={notifications.status}
        soundEnabled={notifications.soundEnabled}
        onChangeStatus={notifications.changeStatus}
        onToggleSound={notifications.toggleSound}
        onSelectRoom={(room) => {
          rooms.selectRoom(room);
          notifications.markRoomRead(room.id);
        }}
        onBackToIcons={() => setSidebarOpen(true)}
        onCreateRoom={rooms.createRoom}
        onJoinByCode={rooms.joinRoomByCode}
        onAcceptInvite={rooms.acceptInvite}
        onDeclineInvite={rooms.declineInvite}
        onSendInvite={rooms.sendInvite}
        onStartDM={rooms.startDM}
        onUploadAvatar={uploadAvatar}
        onChangeUsername={changeUsername}
        onChangePassword={changePassword}
        onChangeDisplayName={changeDisplayName}
        onStartCall={call.startCall}
        onOpenProfileEditor={() => setProfileEditorOpen(true)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {activeRoom ? (
        isVoiceActive ? (
          <VoiceChannelView
            channelName={activeSubRoom.name}
            roomName={activeRoom.name}
            connected={voiceChannel.connected}
            connecting={voiceChannel.connecting}
            participants={voiceChannel.participants}
            muted={voiceChannel.muted}
            error={voiceChannel.error}
            screenSharing={voiceChannel.screenSharing}
            remoteScreens={voiceChannel.remoteScreens}
            onJoin={() => voiceChannel.joinVoice(activeSubRoom.id)}
            onLeave={voiceChannel.leaveVoice}
            onToggleMute={voiceChannel.toggleMute}
            onToggleScreenShare={voiceChannel.toggleScreenShare}
          />
        ) : (
          <ChatRoom
            profile={profile}
            room={activeRoom}
            subRoomId={isDM ? null : subRooms.activeSubRoomId}
            isOwnerUser={isOwnerUser}
            onSignOut={signOut}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            onStartDM={rooms.startDM}
            onRoomRead={notifications.markRoomRead}
            onStartCall={call.startCall}
            onJoinByCode={rooms.joinRoomByCode}
            onRenameRoom={rooms.renameRoom}
            onUpdateServerIcon={rooms.updateServerIcon}
            onOpenProfileEditor={() => setProfileEditorOpen(true)}
          />
        )
      ) : (
        <div className="flex-1 flex items-center justify-center bg-slate-900">
          <p className="text-slate-400 text-sm">Select a server or create one to start chatting.</p>
        </div>
      )}

      <DMHub
        open={dmHubOpen}
        onClose={() => setDmHubOpen(false)}
        profile={profile}
        rooms={rooms.rooms}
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
        onSelectRoom={(room) => {
          rooms.selectRoom(room);
          notifications.markRoomRead(room.id);
        }}
        onStartCall={call.startCall}
      />

      <ProfileEditor
        open={profileEditorOpen}
        onClose={() => setProfileEditorOpen(false)}
        profile={profile}
        onUploadAvatar={uploadAvatar}
        onUpdateBannerDesign={updateBannerDesign}
        onUpdateBgDesign={updateBgDesign}
        onUpdateProfile={updateProfile}
      />

      <CallUI
        callState={call.callState}
        callInfo={call.callInfo}
        muted={voiceChannel.muted}
        callDuration={call.callDuration}
        screenSharing={voiceChannel.screenSharing}
        remoteScreens={voiceChannel.remoteScreens}
        onAccept={call.acceptCall}
        onReject={call.rejectCall}
        onEnd={call.endCall}
        onToggleMute={voiceChannel.toggleMute}
        onToggleScreenShare={voiceChannel.toggleScreenShare}
      />
    </div>
  );
}

export default App;
