-- ============================================================================
-- CogniFlow Migration — Public Showcase Influencer Directory
-- Document Version: 4.2
-- Date: 2026-11-13
-- ============================================================================
-- This migration updates get_public_showcase_data() and adds
-- get_public_influencer_directory() to expose an Influencer Directory
-- containing ONLY: name, handle, profile_url, and brand_name.
-- All sensitive data (emails, notes, phone, metrics, AI drafts) remains protected.
-- Table-level RLS policies and table grants to anon remain strictly revoked.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_showcase_data()
RETURNS JSONB AS $$
DECLARE
    target_org_id UUID;
    result JSONB;
BEGIN
    -- Resolve ONLY the approved CogniFlow agency organization strictly on the server
    SELECT id INTO target_org_id 
    FROM public.organizations 
    WHERE slug = 'cogniflow-agency' 
    LIMIT 1;

    -- If the approved organization has not been provisioned yet, return a safe empty payload.
    -- (No fallback exists: never expose data from any arbitrary or unapproved organization)
    IF target_org_id IS NULL THEN
        RETURN jsonb_build_object(
            'project_status', 'Pending Initialization',
            'generated_at', NOW(),
            'total_influencers', 0,
            'brand_breakdowns', '[]'::jsonb,
            'pipeline_summary', '{}'::jsonb,
            'campaign_progress', jsonb_build_object(
                'total_campaigns', 0,
                'active_campaigns', 0,
                'completed_campaigns', 0
            ),
            'completed_milestones', '[]'::jsonb,
            'influencer_directory', '[]'::jsonb
        );
    END IF;

    -- Build aggregated response strictly scoping every subquery to target_org_id.
    -- Redacts campaign names, dates, creator notes, emails, and pitch content.
    -- Exposes ONLY creator name, handle, profile_url, and brand_name in the directory.
    SELECT jsonb_build_object(
        'project_status', 'Active MVP Outreach',
        'generated_at', NOW(),
        'total_influencers', (
            SELECT COUNT(*) 
            FROM public.influencers 
            WHERE organization_id = target_org_id
        ),
        'brand_breakdowns', (
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'brand_name', b.name,
                    'brand_slug', b.slug,
                    'industry', b.industry,
                    'influencer_count', (
                        SELECT COUNT(*) 
                        FROM public.brand_influencers bi 
                        WHERE bi.brand_id = b.id 
                          AND bi.organization_id = target_org_id
                    ),
                    'active_campaigns', (
                        SELECT COUNT(*) 
                        FROM public.campaigns c 
                        WHERE c.brand_id = b.id 
                          AND c.organization_id = target_org_id 
                          AND c.status = 'active'
                    )
                ) ORDER BY b.name ASC
            ), '[]'::jsonb)
            FROM public.brands b
            WHERE b.organization_id = target_org_id
        ),
        'pipeline_summary', (
            SELECT COALESCE(jsonb_object_agg(status, cnt), '{}'::jsonb)
            FROM (
                SELECT status::TEXT, COUNT(*) as cnt 
                FROM public.outreach_records 
                WHERE organization_id = target_org_id
                GROUP BY status
            ) s
        ),
        'campaign_progress', (
            SELECT jsonb_build_object(
                'total_campaigns', COUNT(*),
                'active_campaigns', COUNT(*) FILTER (WHERE c.status = 'active'),
                'completed_campaigns', COUNT(*) FILTER (WHERE c.status = 'completed')
            )
            FROM public.campaigns c
            WHERE c.organization_id = target_org_id
        ),
        'completed_milestones', jsonb_build_array(
            jsonb_build_object('milestone', 'Phase 0 — Project Initialization & UI Shell', 'status', 'Completed'),
            jsonb_build_object('milestone', 'Phase 1 — Single-Admin Authentication & Database Hardening', 'status', 'Completed'),
            jsonb_build_object('milestone', 'Phase 2 — Creator CRM, Import & Minimal Outreach Foundation', 'status', 'In Progress')
        ),
        'influencer_directory', (
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'name', item.name,
                    'handle', item.handle,
                    'profile_url', item.profile_url,
                    'brand_name', item.brand_name
                ) ORDER BY item.name ASC
            ), '[]'::jsonb)
            FROM (
                SELECT DISTINCT
                    i.name,
                    i.handle,
                    i.profile_url,
                    COALESCE(b.name, 'Unassigned') as brand_name
                FROM public.influencers i
                LEFT JOIN public.brand_influencers bi ON bi.influencer_id = i.id AND bi.organization_id = target_org_id
                LEFT JOIN public.brands b ON b.id = bi.brand_id AND b.organization_id = target_org_id
                WHERE i.organization_id = target_org_id
            ) item
        )
    ) INTO result;

    RETURN result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '';

-- Optional dedicated RPC for querying the public influencer directory independently
CREATE OR REPLACE FUNCTION public.get_public_influencer_directory()
RETURNS JSONB AS $$
DECLARE
    target_org_id UUID;
    result JSONB;
BEGIN
    SELECT id INTO target_org_id 
    FROM public.organizations 
    WHERE slug = 'cogniflow-agency' 
    LIMIT 1;

    IF target_org_id IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'name', item.name,
            'handle', item.handle,
            'profile_url', item.profile_url,
            'brand_name', item.brand_name
        ) ORDER BY item.name ASC
    ), '[]'::jsonb)
    INTO result
    FROM (
        SELECT DISTINCT
            i.name,
            i.handle,
            i.profile_url,
            COALESCE(b.name, 'Unassigned') as brand_name
        FROM public.influencers i
        LEFT JOIN public.brand_influencers bi ON bi.influencer_id = i.id AND bi.organization_id = target_org_id
        LEFT JOIN public.brands b ON b.id = bi.brand_id AND b.organization_id = target_org_id
        WHERE i.organization_id = target_org_id
    ) item;

    RETURN result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '';

-- Explicit Privilege Hardening
REVOKE ALL ON FUNCTION public.get_public_showcase_data() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_showcase_data() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_public_showcase_data() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_public_influencer_directory() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_influencer_directory() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_public_influencer_directory() TO anon, authenticated;

COMMIT;

