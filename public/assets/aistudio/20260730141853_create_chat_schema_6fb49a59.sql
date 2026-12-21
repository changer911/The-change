/*
# Chat app schema: profiles + messages

## Overview
Creates the database tables for a real-time group chat application.
Users sign up with a username + password (the username is mapped to a
synthetic email so Supabase Auth can be used without collecting a real
email address). A profile row stores the chosen display username, and is
created automatically via a trigger when the auth account is created.
Messages live in a single shared chat room visible to all signed-in users.

## 1. New Tables

### profiles
- id (uuid, primary key, references auth.users ON DELETE CASCADE)
  One row per user, keyed to their auth account.
- username (text, unique, not null)
  The user's chosen display name, shown next to their messages.
- created_at (timestamptz, default now())
  When the profile was created.

### messages
- id (uuid, primary key)
- user_id (uuid, not null, default auth.uid(), references auth.users ON DELETE CASCADE)
  The sender. Defaults to the authenticated user so frontend inserts that
  omit user_id still satisfy the INSERT policy's WITH CHECK.
- username (text, not null)
  Denormalized display name captured at send time, so historical messages
  always render a name even if a profile is later changed or deleted, and
  so realtime INSERT events carry the name without an extra join.
- content (text, not null)
  The chat message text.
- created_at (timestamptz, default now())
  When the message was sent.

## 2. Security (Row Level Security)

### profiles
- Enable RLS.
- SELECT: authenticated users can read all profiles (so the chat can show
  who is present). This is intentionally shared data among signed-in users.
- INSERT: a user can insert only their own profile row (auth.uid() = id).
- UPDATE / DELETE: a user can modify only their own profile row.

### messages
- Enable RLS.
- SELECT: authenticated users can read all messages (shared chat room,
  intentionally visible to every signed-in user).
- INSERT: authenticated users can insert only their own messages
  (auth.uid() = user_id, enforced via the DEFAULT auth.uid() + WITH CHECK).
- UPDATE / DELETE: a user can modify only their own messages.

## 3. Automation

### handle_new_user() trigger function
- SECURITY DEFINER function that inserts a profiles row for each new
  auth.users row, reading the chosen username from raw_user_meta_data
  (set by the frontend during signUp).
- An AFTER INSERT trigger on auth.users calls it for every new account,
  so a profile exists by the time the sign-up session is established.

## 4. Notes
- Email confirmation is OFF, so sign-up immediately establishes a session
  and the trigger creates the profile synchronously.
- The user_id DEFAULT auth.uid() is essential: the frontend insert is
  written as .insert({ content, username }) without a user_id, so the
  default fills the owner from the session and the INSERT policy passes.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_all_profiles" ON profiles;
CREATE POLICY "select_all_profiles"
ON profiles FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_profile" ON profiles;
CREATE POLICY "insert_own_profile"
ON profiles FOR INSERT
TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_profile" ON profiles;
CREATE POLICY "update_own_profile"
ON profiles FOR UPDATE
TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "delete_own_profile" ON profiles;
CREATE POLICY "delete_own_profile"
ON profiles FOR DELETE
TO authenticated USING (auth.uid() = id);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_all_messages" ON messages;
CREATE POLICY "select_all_messages"
ON messages FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_messages" ON messages;
CREATE POLICY "insert_own_messages"
ON messages FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_messages" ON messages;
CREATE POLICY "update_own_messages"
ON messages FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_messages" ON messages;
CREATE POLICY "delete_own_messages"
ON messages FOR DELETE
TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS messages_created_at_idx ON messages (created_at);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (new.id, new.raw_user_meta_data->>'username');
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
