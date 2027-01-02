ALTER TABLE public.chatbot_sessions
  ADD COLUMN IF NOT EXISTS nps_score smallint CHECK (nps_score BETWEEN 0 AND 10),
  ADD COLUMN IF NOT EXISTS ces_score smallint CHECK (ces_score BETWEEN 1 AND 7);
