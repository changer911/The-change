/*
# Switch banners from image URLs to preset designs

1. Changes
- Adds `banner_design` text column to profiles (stores a design ID from the frontend preset list).
- Backfills `banner_design` to 'aurora' (default) for all existing rows.
- Drops the old `banner_url` text column since banners are now CSS-based presets, not uploaded images.

2. Security
- No new RLS needed; the column is user-controlled profile metadata, same as display_name/bio.
*/

ALTER TABLE profiles ADD COLUMN banner_design text;
UPDATE profiles SET banner_design = 'aurora' WHERE banner_design IS NULL;
ALTER TABLE profiles ALTER COLUMN banner_design SET DEFAULT 'aurora';
ALTER TABLE profiles DROP COLUMN banner_url;
