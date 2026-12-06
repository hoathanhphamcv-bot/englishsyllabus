-- 010: Cho phép tải video ngắn (≤10 MB) lên kho `media` cho từ vựng
update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif',
      'audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/webm','audio/ogg',
      'video/mp4','video/webm','video/quicktime']
where id = 'media';

-- Cột video/emoji (đã có từ 009; chạy lại không sao)
alter table public.vocab_items add column if not exists video_url text;
alter table public.vocab_items add column if not exists emoji text;

select id || ' · ' || file_size_limit || ' bytes · ' || array_length(allowed_mime_types, 1) || ' loại file' as result from storage.buckets where id = 'media';
