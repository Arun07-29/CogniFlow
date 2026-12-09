-- ============================================================================
-- CogniFlow — Safe Fresh Operational Data Reset Script
-- ============================================================================
-- PURPOSE:
-- Clears all previous operational records so CogniFlow starts completely fresh:
--   - audit_logs
--   - outreach_messages (including immutable 'sent' history)
--   - ai_generations
--   - outreach_records
--   - brand_influencers
--   - campaigns
--   - import_jobs
--   - influencers
--
-- STRICTLY PRESERVES:
--   - auth.users
--   - public.organizations
--   - public.organization_members (single-admin binding)
--   - public.brands (all client workspaces)
--   - Schema, tables, enums, triggers, indexes, and RLS policies
--
-- HOW TO RUN:
-- Open Supabase Dashboard -> SQL Editor -> Paste & Execute this entire script.
-- ============================================================================

BEGIN;

-- Temporarily suspend sent-message delete guard ONLY inside this privileged
-- transaction so old sent outreach_messages can be cleared cleanly.
ALTER TABLE public.outreach_messages DISABLE TRIGGER validate_outreach_message_lifecycle_trigger;

DO $$
DECLARE
    target_org_id UUID;
BEGIN
    SELECT id INTO target_org_id
    FROM public.organizations
    WHERE slug = 'cogniflow-agency'
    LIMIT 1;

    IF target_org_id IS NULL THEN
        RAISE EXCEPTION 'Organization "cogniflow-agency" not found. Aborting reset.';
    END IF;

    -- Delete in foreign-key dependency order strictly scoped to target_org_id
    DELETE FROM public.audit_logs WHERE organization_id = target_org_id;
    DELETE FROM public.outreach_messages WHERE organization_id = target_org_id;
    DELETE FROM public.ai_generations WHERE organization_id = target_org_id;
    DELETE FROM public.outreach_records WHERE organization_id = target_org_id;
    DELETE FROM public.brand_influencers WHERE organization_id = target_org_id;
    DELETE FROM public.campaigns WHERE organization_id = target_org_id;
    DELETE FROM public.import_jobs WHERE organization_id = target_org_id;
    DELETE FROM public.influencers WHERE organization_id = target_org_id;

    RAISE NOTICE 'Operational data cleared cleanly for organization % while preserving organizations, admin account, and brand workspaces.', target_org_id;
END $$;

ALTER TABLE public.outreach_messages ENABLE TRIGGER validate_outreach_message_lifecycle_trigger;

COMMIT;
