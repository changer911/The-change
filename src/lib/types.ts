export type PresenceStatus = 'online' | 'offline' | 'dnd';

export interface Profile {
  id: string;
  username: string;
  created_at: string;
  avatar_url: string | null;
  status: PresenceStatus;
  display_name: string | null;
  bio: string | null;
  banner_design: string | null;
  custom_status: string | null;
  login_id: string | null;
  quote: string | null;
  profile_image_url: string | null;
  pronouns: string | null;
  location: string | null;
  bg_design: string | null;
  dopes?: number;
  sent_messages_count?: number;
  owned_designs?: string[];
  equipped_design_id?: string | null;
  equipped_island_id?: string | null;
  equipped_nameplate_id?: string | null;
  is_permanent_owner?: boolean;
  mod_expires_at?: string | null;
  dopes_gifted_today?: number;
  dopes_gift_date?: string | null;
  disable_doomsday_animations?: boolean;
}

export interface AdminAbuseEvent {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  created_by: string;
  created_at: string;
  cancelled_at: string | null;
}

export interface AdminAbuseBroadcast {
  id: string;
  message: string;
  sender_id: string;
  sender_name: string;
  created_at: string;
  expires_at: string;
}

export const MODERATORS = ['owner', 'U00T', 'ZR2', 'Prygz_24', 'evaanpoops67'];

export function isModerator(username: string): boolean {
  return MODERATORS.some((m) => m.toLowerCase() === username.toLowerCase());
}

export function displayName(profile: { username: string; display_name: string | null }): string {
  return profile.display_name || profile.username;
}

export interface PollOption {
  id: string;
  poll_id: string;
  text: string;
  ordinal: number;
  votes?: { user_id: string }[];
}

export interface Poll {
  id: string;
  room_id: string;
  question: string;
  created_by: string;
  created_at: string;
  closed_at: string | null;
  options: PollOption[];
}

export type MeetingType = 'online' | 'offline';
export type MeetingRsvpStatus = 'accepted' | 'declined';

export interface MeetingRsvp {
  meeting_id: string;
  user_id: string;
  status: MeetingRsvpStatus;
}

export interface Meeting {
  id: string;
  room_id: string;
  sub_room_id: string | null;
  created_by: string;
  title: string;
  description: string;
  meeting_type: MeetingType;
  location: string;
  cover_url: string | null;
  starts_at: string;
  created_at: string;
  rsvps: MeetingRsvp[];
}

export interface CreateMeetingFormData {
  title: string;
  description: string;
  meetingType: MeetingType;
  location: string;
  startsAt: string;
}

export interface Message {
  id: string;
  user_id: string;
  username: string;
  content: string;
  created_at: string;
  room_id: string;
  sub_room_id: string | null;
  image_url: string | null;
  voice_url: string | null;
  voice_duration: number | null;
  poll_id: string | null;
  meeting_id?: string | null;
  reply_to: string | null;
  poll?: Poll | null;
}

export interface PresenceUser {
  user_id?: string;
  username: string;
  joined_at: number;
  avatar_url?: string | null;
  status?: PresenceStatus;
  display_name?: string | null;
  equipped_design_id?: string | null;
  equipped_nameplate_id?: string | null;
}

export interface RoomMemberWithProfile {
  room_id: string;
  user_id: string;
  joined_at: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  status: PresenceStatus;
  equipped_design_id?: string | null;
  equipped_nameplate_id?: string | null;
}

export interface SubRoom {
  id: string;
  room_id: string;
  name: string;
  type: 'text' | 'voice';
  ordinal: number;
  created_at: string;
}

export interface Room {
  id: string;
  name: string;
  join_code: string;
  is_public: boolean;
  owner_id: string | null;
  created_at: string;
  dm_participant_a: string | null;
  dm_participant_b: string | null;
  icon_url: string | null;
}

export interface RoomInviteWithRoom extends RoomInvite {
  room: Room;
}

export interface RoomInvite {
  id: string;
  room_id: string;
  inviter_id: string;
  invitee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
}

export interface RoomMember {
  room_id: string;
  user_id: string;
  joined_at: string;
  username?: string;
}

export interface Friend {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  responded_at: string | null;
}
