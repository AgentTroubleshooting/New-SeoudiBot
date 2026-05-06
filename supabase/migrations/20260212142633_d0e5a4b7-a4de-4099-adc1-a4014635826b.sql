
-- chat_messages: remove public INSERT (edge functions use service role)
DROP POLICY IF EXISTS "Anyone can insert messages" ON public.chat_messages;

-- chat_sessions: remove public INSERT
DROP POLICY IF EXISTS "Anyone can create sessions" ON public.chat_sessions;

-- quiz_results: remove public INSERT (not used from client anymore)
DROP POLICY IF EXISTS "Allow public insert quiz_results" ON public.quiz_results;

-- simulation_sessions: remove public INSERT and UPDATE
DROP POLICY IF EXISTS "Allow public insert simulation_sessions" ON public.simulation_sessions;
DROP POLICY IF EXISTS "Allow public update simulation_sessions" ON public.simulation_sessions;

-- test_attempts: remove the overly permissive DELETE policy, replace with admin-only via edge functions
DROP POLICY IF EXISTS "test_attempts_delete_policy" ON public.test_attempts;
