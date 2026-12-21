-- Allow all authenticated users to see room members (rooms are shared in this app)
DROP POLICY IF EXISTS "select_own_members" ON room_members;
CREATE POLICY "select_all_members" ON room_members
  FOR SELECT TO authenticated USING (true);

-- Enable realtime for room_members if not already
ALTER TABLE room_members REPLICA IDENTITY FULL;
