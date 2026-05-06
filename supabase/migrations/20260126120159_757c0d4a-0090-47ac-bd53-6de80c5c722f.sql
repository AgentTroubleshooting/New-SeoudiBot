-- Add review tracking columns to test_attempts
ALTER TABLE public.test_attempts
ADD COLUMN reviewed_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN review_confirmed BOOLEAN DEFAULT FALSE,
ADD COLUMN review_confirmed_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;