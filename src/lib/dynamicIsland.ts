import type { CallState } from '@/hooks/useCall';

export type DynamicIslandMode =
  | 'incoming_call'
  | 'calling'
  | 'active_call'
  | 'call_ended'
  | 'voice_recording'
  | 'voice_channel'
  | 'expanded'
  | 'incoming_message'
  | 'charging_notice'
  | 'admin_abuse_active'
  | 'dnd'
  | 'admin_abuse_scheduled'
  | 'idle';

export const INCOMING_MESSAGE_DISPLAY_MS = 5000;

export interface IncomingIslandMessage {
  id: string;
  roomId: string;
  subRoomId?: string | null;
  roomName: string;
  channelName?: string | null;
  isDM: boolean;
  senderName: string;
  senderAvatar: string | null;
  roomIconUrl: string | null;
  previewText: string;
  receivedAt: number;
}

export function shouldPlayIncomingSound(opts: {
  isSelf: boolean;
  isDnd: boolean;
  soundEnabled: boolean;
}): boolean {
  return !opts.isSelf && !opts.isDnd && opts.soundEnabled;
}

export function shouldShowIncomingIslandPreview(opts: {
  isSelf: boolean;
  isDnd: boolean;
}): boolean {
  return !opts.isSelf && !opts.isDnd;
}

export interface BatteryTelemetry {
  level: number; // 0..100
  charging: boolean;
  supported: boolean;
}

export interface DynamicIslandResolveInput {
  callState: CallState;
  hasCallInfo: boolean;
  voiceRecording: boolean;
  voiceChannelConnected?: boolean;
  expanded: boolean;
  hasIncomingMessage: boolean;
  chargingNoticeActive: boolean;
  isDnd: boolean;
  adminAbusePhase?: 'idle' | 'scheduled' | 'active';
}

export function resolveDynamicIslandMode(
  input: DynamicIslandResolveInput,
): DynamicIslandMode {
  if (input.hasCallInfo && input.callState === 'incoming') return 'incoming_call';
  if (input.hasCallInfo && input.callState === 'calling') return 'calling';
  if (input.hasCallInfo && input.callState === 'connected') return 'active_call';
  if (input.hasCallInfo && input.callState === 'ended') return 'call_ended';
  if (input.voiceRecording) return 'voice_recording';
  if (input.voiceChannelConnected) return 'voice_channel';
  if (input.expanded) return 'expanded';
  if (input.hasIncomingMessage) return 'incoming_message';
  if (input.chargingNoticeActive) return 'charging_notice';
  if (input.adminAbusePhase === 'active') return 'admin_abuse_active';
  if (input.isDnd) return 'dnd';
  if (input.adminAbusePhase === 'scheduled') return 'admin_abuse_scheduled';
  return 'idle';
}

export function formatIslandTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface WeekDayCell {
  letter: string;
  short3: string;
  dayNumber: number;
  isToday: boolean;
  isWeekend: boolean;
}

export interface CalendarClockSummary {
  monthShort: string;
  weekdayShort: string;
  dayOfMonth: number;
  time24: string;
  fullDateLabel: string;
  weekDays: WeekDayCell[];
}

const WEEK_LETTERS_MON_FIRST = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEK_SHORT3_MON_FIRST = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getCalendarClockSummary(now: Date): CalendarClockSummary {
  const d = Number.isNaN(now.getTime()) ? new Date() : now;
  // Monday = 0 .. Sunday = 6
  const jsDay = d.getDay();
  const monOffset = (jsDay + 6) % 7;

  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - monOffset);
  const weekDays: WeekDayCell[] = [];
  for (let i = 0; i < 7; i++) {
    const cellDate = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    weekDays.push({
      letter: WEEK_LETTERS_MON_FIRST[i],
      short3: WEEK_SHORT3_MON_FIRST[i],
      dayNumber: cellDate.getDate(),
      isToday: i === monOffset,
      isWeekend: i >= 5,
    });
  }

  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const monthShort = MONTHS_SHORT[d.getMonth()] ?? 'Jan';
  const weekdayShort = WEEK_SHORT3_MON_FIRST[monOffset] ?? 'MON';
  const dayOfMonth = d.getDate();

  return {
    monthShort,
    weekdayShort,
    dayOfMonth,
    time24: `${hh}:${mm}`,
    fullDateLabel: `${monthShort} ${dayOfMonth}, ${d.getFullYear()}`,
    weekDays,
  };
}
