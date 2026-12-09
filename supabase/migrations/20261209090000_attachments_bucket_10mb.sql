-- Enforce the 10 MiB attachment limit (MAX_ATTACHMENT_SIZE_BYTES) in storage itself, so an
-- oversized file is refused at upload time instead of only being caught when the API verifies it.
update storage.buckets
set file_size_limit = 10485760
where id = 'attachments';
