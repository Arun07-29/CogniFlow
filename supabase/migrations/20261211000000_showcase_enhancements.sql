-- ============================================================================
-- CogniFlow Migration — Public Showcase Enhancements
-- Date: 2026-12-11
-- ============================================================================
-- Safely extends get_public_showcase_data() to:
-- 1. Include 'added_at' (COALESCE(bi.created_at, i.created_at)) in
--    influencer_directory for DD MMM YYYY addition date display.
-- 2. Include 'outreach_items' with public-only fields (brand_name,
--    influencer_name, handle, profile_url, status, status_date, date_source)
--    for interactive brand-wise Live Distribution drill-down.
-- 3. Preserve SECURITY DEFINER, SET search_path = '', cogniflow-agency scope,
--    and strict exclusion of private notes, emails, or message bodies.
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

    -- Safe empty payload if organization is not provisioned yet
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
            'influencer_directory', '[]'::jsonb,
            'outreach_items', '[]'::jsonb,
            'date_wise_progress', '[]'::jsonb,
            'date_wise_brand_progress', '[]'::jsonb
        );
    END IF;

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
                          AND bi.status = 'active'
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
                SELECT r.status::TEXT, COUNT(*) AS cnt
                FROM public.outreach_records r
                INNER JOIN public.brand_influencers bi
                    ON bi.id = r.brand_influencer_id
                   AND bi.organization_id = target_org_id
                   AND bi.status = 'active'
                WHERE r.organization_id = target_org_id
                GROUP BY r.status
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
        'completed_milestones', '[]'::jsonb,
        'influencer_directory', (
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'name', item.name,
                    'handle', item.handle,
                    'profile_url', item.profile_url,
                    'brand_name', item.brand_name,
                    'added_at', item.added_at
                ) ORDER BY item.name ASC
            ), '[]'::jsonb)
            FROM (
                SELECT DISTINCT
                    i.name,
                    i.handle,
                    i.profile_url,
                    COALESCE(b.name, 'Unassigned') AS brand_name,
                    COALESCE(bi.created_at, i.created_at) AS added_at
                FROM public.influencers i
                LEFT JOIN public.brand_influencers bi
                    ON bi.influencer_id = i.id
                    AND bi.organization_id = target_org_id
                    AND bi.status = 'active'
                LEFT JOIN public.brands b
                    ON b.id = bi.brand_id
                    AND b.organization_id = target_org_id
                WHERE i.organization_id = target_org_id
            ) item
        ),
        'outreach_items', (
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'id', o.id,
                    'brand_name', o.brand_name,
                    'influencer_name', o.influencer_name,
                    'handle', o.handle,
                    'profile_url', o.profile_url,
                    'status', o.status,
                    'status_date', o.status_date,
                    'date_source', o.date_source
                ) ORDER BY o.status_date DESC NULLS LAST, o.influencer_name ASC
            ), '[]'::jsonb)
            FROM (
                SELECT
                    r.id,
                    b.name AS brand_name,
                    i.name AS influencer_name,
                    i.handle,
                    i.profile_url,
                    r.status::TEXT AS status,
                    CASE
                        WHEN r.status = 'sent' AND sent_msg.sent_at IS NOT NULL THEN sent_msg.sent_at
                        WHEN audit_entry.changed_at IS NOT NULL THEN audit_entry.changed_at
                        ELSE r.status_updated_at
                    END AS status_date,
                    CASE
                        WHEN r.status = 'sent' AND sent_msg.sent_at IS NOT NULL THEN 'sent_at'
                        WHEN audit_entry.changed_at IS NOT NULL THEN 'audit_log'
                        ELSE 'status_updated_at'
                    END AS date_source
                FROM public.outreach_records r
                INNER JOIN public.brand_influencers bi
                    ON bi.id = r.brand_influencer_id
                   AND bi.organization_id = target_org_id
                   AND bi.status = 'active'
                INNER JOIN public.brands b
                    ON b.id = r.brand_id
                   AND b.organization_id = target_org_id
                INNER JOIN public.influencers i
                    ON i.id = r.influencer_id
                   AND i.organization_id = target_org_id
                LEFT JOIN LATERAL (
                    SELECT MAX(m.sent_at) AS sent_at
                    FROM public.outreach_messages m
                    WHERE m.outreach_record_id = r.id
                      AND m.organization_id = target_org_id
                      AND m.status = 'sent'
                      AND m.sent_at IS NOT NULL
                ) sent_msg ON TRUE
                LEFT JOIN LATERAL (
                    SELECT MAX(al.created_at) AS changed_at
                    FROM public.audit_logs al
                    WHERE al.organization_id = target_org_id
                      AND al.entity_type = 'outreach_records'
                      AND al.entity_id = r.id
                      AND al.action = 'outreach_status_change'
                      AND al.new_values->>'status' = r.status::TEXT
                ) audit_entry ON TRUE
                WHERE r.organization_id = target_org_id
            ) o
        ),
        'date_wise_progress', (
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'date', to_char(daily.activity_date, 'YYYY-MM-DD'),
                    'influencers_added', daily.influencers_added,
                    'outreach_completed', daily.outreach_completed
                ) ORDER BY daily.activity_date ASC
            ), '[]'::jsonb)
            FROM (
                SELECT
                    activity_date,
                    SUM(added_cnt)::INTEGER AS influencers_added,
                    SUM(outreach_cnt)::INTEGER AS outreach_completed
                FROM (
                    SELECT
                        (i.created_at AT TIME ZONE 'UTC')::DATE AS activity_date,
                        COUNT(*)::INTEGER AS added_cnt,
                        0::INTEGER AS outreach_cnt
                    FROM public.influencers i
                    WHERE i.organization_id = target_org_id
                    GROUP BY (i.created_at AT TIME ZONE 'UTC')::DATE

                    UNION ALL

                    SELECT
                        (m.sent_at AT TIME ZONE 'UTC')::DATE AS activity_date,
                        0::INTEGER AS added_cnt,
                        COUNT(*)::INTEGER AS outreach_cnt
                    FROM public.outreach_messages m
                    WHERE m.organization_id = target_org_id
                      AND m.status = 'sent'
                      AND m.sent_at IS NOT NULL
                    GROUP BY (m.sent_at AT TIME ZONE 'UTC')::DATE

                    UNION ALL

                    SELECT
                        (r.status_updated_at AT TIME ZONE 'UTC')::DATE AS activity_date,
                        0::INTEGER AS added_cnt,
                        COUNT(*)::INTEGER AS outreach_cnt
                    FROM public.outreach_records r
                    WHERE r.organization_id = target_org_id
                      AND r.status IN (
                          'sent',
                          'seen',
                          'replied',
                          'interested',
                          'not_interested',
                          'follow_up_needed',
                          'collaborating'
                      )
                      AND NOT EXISTS (
                          SELECT 1
                          FROM public.outreach_messages m2
                          WHERE m2.outreach_record_id = r.id
                            AND m2.organization_id = target_org_id
                            AND m2.status = 'sent'
                      )
                    GROUP BY (r.status_updated_at AT TIME ZONE 'UTC')::DATE
                ) combined
                GROUP BY activity_date
            ) daily
        ),
        'date_wise_brand_progress', (
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'brand_name', b_daily.brand_name,
                    'date', to_char(b_daily.activity_date, 'YYYY-MM-DD'),
                    'influencers_added', b_daily.influencers_added,
                    'outreach_completed', b_daily.outreach_completed
                ) ORDER BY b_daily.activity_date ASC, b_daily.brand_name ASC
            ), '[]'::jsonb)
            FROM (
                SELECT
                    b.name AS brand_name,
                    combined.activity_date,
                    SUM(combined.added_cnt)::INTEGER AS influencers_added,
                    SUM(combined.outreach_cnt)::INTEGER AS outreach_completed
                FROM (
                    SELECT
                        bi.brand_id,
                        (bi.created_at AT TIME ZONE 'UTC')::DATE AS activity_date,
                        COUNT(*)::INTEGER AS added_cnt,
                        0::INTEGER AS outreach_cnt
                    FROM public.brand_influencers bi
                    WHERE bi.organization_id = target_org_id
                      AND bi.status = 'active'
                    GROUP BY bi.brand_id, (bi.created_at AT TIME ZONE 'UTC')::DATE

                    UNION ALL

                    SELECT
                        r.brand_id,
                        (m.sent_at AT TIME ZONE 'UTC')::DATE AS activity_date,
                        0::INTEGER AS added_cnt,
                        COUNT(*)::INTEGER AS outreach_cnt
                    FROM public.outreach_messages m
                    INNER JOIN public.outreach_records r
                        ON r.id = m.outreach_record_id
                       AND r.organization_id = target_org_id
                    WHERE m.organization_id = target_org_id
                      AND m.status = 'sent'
                      AND m.sent_at IS NOT NULL
                    GROUP BY r.brand_id, (m.sent_at AT TIME ZONE 'UTC')::DATE

                    UNION ALL

                    SELECT
                        r.brand_id,
                        (r.status_updated_at AT TIME ZONE 'UTC')::DATE AS activity_date,
                        0::INTEGER AS added_cnt,
                        COUNT(*)::INTEGER AS outreach_cnt
                    FROM public.outreach_records r
                    WHERE r.organization_id = target_org_id
                      AND r.status IN (
                          'sent',
                          'seen',
                          'replied',
                          'interested',
                          'not_interested',
                          'follow_up_needed',
                          'collaborating'
                      )
                      AND NOT EXISTS (
                          SELECT 1
                          FROM public.outreach_messages m2
                          WHERE m2.outreach_record_id = r.id
                            AND m2.organization_id = target_org_id
                            AND m2.status = 'sent'
                      )
                    GROUP BY r.brand_id, (r.status_updated_at AT TIME ZONE 'UTC')::DATE
                ) combined
                INNER JOIN public.brands b
                    ON b.id = combined.brand_id
                   AND b.organization_id = target_org_id
                GROUP BY b.name, combined.activity_date
            ) b_daily
        )
    ) INTO result;

    RETURN result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.get_public_showcase_data() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_showcase_data() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_public_showcase_data() TO anon, authenticated;

COMMIT;
