-- Auto-resolve inactive conversations every 5 minutes.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron not installed - skipping auto-resolve cron registration';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM cron.job
    WHERE jobname = 'wacrm-auto-resolve-conversations'
  ) THEN
    PERFORM cron.unschedule('wacrm-auto-resolve-conversations');
  END IF;
  PERFORM cron.schedule(
    'wacrm-auto-resolve-conversations',
    '*/5 * * * *',
    $$SELECT public._wa_cron_post('/api/public/hooks/auto-resolve-conversations');$$
  );
END $$;
