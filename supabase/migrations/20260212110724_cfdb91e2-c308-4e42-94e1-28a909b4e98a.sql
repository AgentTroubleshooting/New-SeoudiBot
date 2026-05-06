
INSERT INTO public.app_settings (key, value)
VALUES ('chat_enabled', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;
