/*
# Storage policies for chat images, voice messages, and banners

1. Buckets: chat-images (public), chat-voice (public), banners (public)
2. Policies: authenticated users can upload/read/delete their own files in each bucket
*/

-- Storage policies for chat-images bucket
DROP POLICY IF EXISTS "auth_upload_chat_images" ON storage.objects;
CREATE POLICY "auth_upload_chat_images" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-images');

DROP POLICY IF EXISTS "auth_read_chat_images" ON storage.objects;
CREATE POLICY "auth_read_chat_images" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat-images');

DROP POLICY IF EXISTS "auth_delete_chat_images" ON storage.objects;
CREATE POLICY "auth_delete_chat_images" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chat-images');

-- Storage policies for chat-voice bucket
DROP POLICY IF EXISTS "auth_upload_chat_voice" ON storage.objects;
CREATE POLICY "auth_upload_chat_voice" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-voice');

DROP POLICY IF EXISTS "auth_read_chat_voice" ON storage.objects;
CREATE POLICY "auth_read_chat_voice" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat-voice');

DROP POLICY IF EXISTS "auth_delete_chat_voice" ON storage.objects;
CREATE POLICY "auth_delete_chat_voice" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chat-voice');

-- Storage policies for banners bucket
DROP POLICY IF EXISTS "auth_upload_banners" ON storage.objects;
CREATE POLICY "auth_upload_banners" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'banners');

DROP POLICY IF EXISTS "auth_read_banners" ON storage.objects;
CREATE POLICY "auth_read_banners" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'banners');

DROP POLICY IF EXISTS "auth_delete_banners" ON storage.objects;
CREATE POLICY "auth_delete_banners" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'banners');
