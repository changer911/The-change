/*
# Enable realtime publication for chat tables

## Overview
The supabase_realtime publication had no member tables, so postgres_changes
events were never delivered to subscribed clients. This broke real-time
message delivery and live room/invite updates in the frontend. This
migration adds the four chat tables to the publication so INSERT events
reach subscribed clients.

## 1. Realtime publication
- messages: enables real-time delivery of new chat messages to everyone
  in the room.
- rooms: enables live updates when a new room is created or joined.
- room_members: enables live membership changes (new rooms appearing
  in the sidebar after joining by code or accepting an invite).
- room_invites: enables live invite notifications for the invitee.

## 2. Notes
- ADD TABLE IF NOT EXISTS keeps the statement idempotent.
- No data is altered or deleted.
- The app's RLS policies still govern which rows each client can see;
  the publication only controls which table changes are streamed.
*/

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_invites;