ALTER TABLE public.branch_chat_feedback
  ADD COLUMN admin_reply text DEFAULT NULL,
  ADD COLUMN admin_reply_at timestamp with time zone DEFAULT NULL,
  ADD COLUMN reply_read_at timestamp with time zone DEFAULT NULL;