ALTER TABLE public.chat_feedback ADD COLUMN admin_reply text DEFAULT NULL;
ALTER TABLE public.chat_feedback ADD COLUMN admin_reply_at timestamp with time zone DEFAULT NULL;

CREATE POLICY "Admins can update feedback" ON public.chat_feedback FOR UPDATE TO public USING (has_role(auth.uid(), 'admin'::app_role));