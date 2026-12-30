ALTER TYPE public.export_dataset ADD VALUE IF NOT EXISTS 'first_customer_messages';

CREATE INDEX IF NOT EXISTS idx_conversations_first_customer_export
  ON public.conversations (workspace_id, channel, id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_messages_first_customer_export
  ON public.messages (conversation_id, created_at, id)
  WHERE direction = 'inbound' AND is_internal = false AND deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.export_first_customer_messages(
  _workspace_id uuid,
  _channels text[],
  _from date DEFAULT NULL,
  _to date DEFAULT NULL,
  _timezone text DEFAULT 'UTC',
  _limit integer DEFAULT 5000
)
RETURNS TABLE (
  conversation_id uuid,
  contact_id uuid,
  contact_name text,
  contact_phone text,
  channel text,
  channel_account_id text,
  first_message_id uuid,
  first_message_at timestamptz,
  message_type text,
  media_type text,
  body text
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH first_customer_messages AS (
    SELECT
      c.id AS conversation_id,
      c.contact_id,
      c.channel,
      c.channel_account_id,
      first_msg.id AS first_message_id,
      first_msg.created_at AS first_message_at,
      first_msg.message_type::text AS message_type,
      first_msg.media_type,
      first_msg.body
    FROM public.conversations AS c
    JOIN LATERAL (
      SELECT m.id, m.created_at, m.message_type, m.media_type, m.body
      FROM public.messages AS m
      WHERE m.conversation_id = c.id
        AND m.workspace_id = c.workspace_id
        AND m.direction = 'inbound'
        AND m.is_internal = false
        AND m.deleted_at IS NULL
      ORDER BY m.created_at ASC, m.id ASC
      LIMIT 1
    ) AS first_msg ON true
    WHERE c.workspace_id = _workspace_id
      AND c.deleted_at IS NULL
      AND c.channel::text = ANY(_channels)
  )
  SELECT
    first_msg.conversation_id,
    first_msg.contact_id,
    COALESCE(
      contact.display_name,
      contact.name,
      NULLIF(concat_ws(' ', contact.first_name, contact.last_name), '')
    ) AS contact_name,
    contact.phone AS contact_phone,
    first_msg.channel::text AS channel,
    first_msg.channel_account_id::text AS channel_account_id,
    first_msg.first_message_id,
    first_msg.first_message_at,
    first_msg.message_type,
    first_msg.media_type,
    first_msg.body
  FROM first_customer_messages AS first_msg
  JOIN public.contacts AS contact
    ON contact.id = first_msg.contact_id
    AND contact.workspace_id = _workspace_id
  WHERE (_from IS NULL OR (first_msg.first_message_at AT TIME ZONE _timezone)::date >= _from)
    AND (_to IS NULL OR (first_msg.first_message_at AT TIME ZONE _timezone)::date <= _to)
  ORDER BY first_msg.first_message_at DESC, first_msg.conversation_id
  LIMIT GREATEST(1, LEAST(COALESCE(_limit, 5000), 50000));
$$;

REVOKE ALL ON FUNCTION public.export_first_customer_messages(uuid, text[], date, date, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.export_first_customer_messages(uuid, text[], date, date, text, integer)
  TO service_role;
