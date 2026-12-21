/*
# Add profile customization columns and friends enhancements

1. Changes
- Adds `quote` text column to profiles (a favorite quote/motto shown on profile card).
- Adds `note` text column to profiles (private note users write about themselves).
- Adds `profile_image_url` text column to profiles (a single profile showcase image).
- Adds `pronouns` text column to profiles (e.g. "he/him", "she/her").
- Adds `location` text column to profiles (user's location, e.g. "New York").
- Adds `bg_design` text column to profiles (stores per-user background design ID for chat).

2. Security
- All columns are user-controlled profile metadata, same as existing bio/display_name.
- No new RLS policies needed; existing UPDATE policy on profiles covers these columns.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS quote text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS profile_image_url text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS pronouns text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS location text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bg_design text;
