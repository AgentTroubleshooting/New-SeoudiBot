
-- Recreate triggers for updating total_messages on session tables
CREATE TRIGGER on_chat_message_insert
  AFTER INSERT ON public.chat_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_session_message_count();

CREATE TRIGGER on_branch_chat_message_insert
  AFTER INSERT ON public.branch_chat_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_branch_session_message_count();

CREATE TRIGGER on_magazine_chat_message_insert
  AFTER INSERT ON public.magazine_chat_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.update_magazine_session_message_count();
