-- ============================================================================
-- CogniFlow Migration — Workspace Expansion & Showcase Date-Wise Progress
-- Date: 2026-12-09
-- ============================================================================
-- 1. Pre-seed the two new brand workspaces for cogniflow-agency:
--    - Rundown Creative (rundown-creative)
--    - Rundown Creative Community (rundown-creative-community)
-- 2. Harden update_updated_at_column() search_path and organizations grants.
-- 3. Update get_public_showcase_data() to:
--    - Filter out archived brand_influencers associations
--    - Return chronological 'date_wise_progress' distinguishing influencers
--      uploaded/added vs. actual Instagram outreach completed (strictly
--      excluding not_contacted and draft_ready imports).
-- ============================================================================

BEGIN;

-- 1. Insert the two new brand workspaces idempotently for the approved agency
DO $$
DECLARE
    target_org_id UUID;
BEGIN
    SELECT id INTO target_org_id
    FROM public.organizations
    WHERE slug = 'cogniflow-agency'
    LIMIT 1;

    IF target_org_id IS NOT NULL THEN
        -- Correct brand industries for existing workspaces
        UPDATE public.brands
        SET industry = 'Skincare & Beauty'
        WHERE organization_id = target_org_id AND slug = 'la-glamor';

        UPDATE public.brands
        SET industry = 'Footwear'
        WHERE organization_id = target_org_id AND slug IN ('nukh', 'rinks');

        INSERT INTO public.brands (organization_id, name, slug, industry)
        VALUES
            (target_org_id, 'Rundown Creative', 'rundown-creative', 'Creative Agency'),
            (target_org_id, 'Rundown Creative Community', 'rundown-creative-community', 'Creator Community')
        ON CONFLICT (organization_id, slug) DO NOTHING;
    END IF;
END $$;

-- 2. Harden trigger helper search_path and organizations table privileges
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

REVOKE INSERT, DELETE ON public.organizations FROM authenticated;

-- 3. Tighten direct anonymous access to standalone directory RPC (Showcase uses get_public_showcase_data)
REVOKE ALL ON FUNCTION public.get_public_influencer_directory() FROM PUBLIC, anon, authenticated;

-- 4. Update Public Showcase RPC with archived filtering & date-wise outreach progress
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
                SELECT status::TEXT, COUNT(*) AS cnt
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
        'completed_milestones', '[]'::jsonb,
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
                    COALESCE(b.name, 'Unassigned') AS brand_name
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
                    -- Influencers uploaded / added on each date
                    SELECT
                        (i.created_at AT TIME ZONE 'UTC')::DATE AS activity_date,
                        COUNT(*)::INTEGER AS added_cnt,
                        0::INTEGER AS outreach_cnt
                    FROM public.influencers i
                    WHERE i.organization_id = target_org_id
                    GROUP BY (i.created_at AT TIME ZONE 'UTC')::DATE

                    UNION ALL

                    -- Actual manually sent outreach DMs recorded in outreach_messages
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

                    -- Contacted outreach records without sent DM snapshots (excludes not_contacted & draft_ready)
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

-- 5. Allow admin_delete_outreach_records RPC to clear historical outreach records cleanly
CREATE OR REPLACE FUNCTION public.validate_outreach_message_lifecycle()
RETURNS TRIGGER AS $$
BEGIN
    -- 1. DELETE: reject deletion of sent messages unless invoked inside verified admin_delete_outreach_records
    IF (TG_OP = 'DELETE') THEN
        IF (OLD.status = 'sent' AND current_setting('cogniflow.admin_clear_outreach', true) IS DISTINCT FROM '1') THEN
            RAISE EXCEPTION 'Historical sent outreach messages are permanent and cannot be deleted.';
        END IF;
        RETURN OLD;
    END IF;

    -- 2. INSERT: strictly require initial status = 'draft' and clean initial state
    IF (TG_OP = 'INSERT') THEN
        IF (NEW.status != 'draft') THEN
            RAISE EXCEPTION 'Newly inserted outreach messages must have status = ''draft''. Direct creation with status ''%'' is rejected.', NEW.status;
        END IF;

        IF (NEW.approved_at IS NOT NULL OR NEW.approved_by IS NOT NULL OR
            NEW.sent_at IS NOT NULL OR NEW.sent_by IS NOT NULL OR NEW.sent_copy IS NOT NULL) THEN
            RAISE EXCEPTION 'Approval and sending metadata cannot be supplied during initial draft creation.';
        END IF;

        RETURN NEW;
    END IF;

    -- 3. UPDATE: strict lifecycle transitions, relationship immutability, and state checks
    IF (TG_OP = 'UPDATE') THEN
        IF (NEW.id IS DISTINCT FROM OLD.id OR
            NEW.organization_id IS DISTINCT FROM OLD.organization_id OR
            NEW.outreach_record_id IS DISTINCT FROM OLD.outreach_record_id OR
            NEW.ai_generation_id IS DISTINCT FROM OLD.ai_generation_id OR
            NEW.message_type IS DISTINCT FROM OLD.message_type OR
            NEW.sequence_number IS DISTINCT FROM OLD.sequence_number) THEN
            RAISE EXCEPTION 'Message identity and relationship fields (id, organization_id, outreach_record_id, ai_generation_id, message_type, sequence_number) are immutable after creation.';
        END IF;

        IF (OLD.status = 'sent') THEN
            RAISE EXCEPTION 'Sent outreach messages are immutable historical records. Compose a new sequential follow-up message instead.';
        END IF;

        IF (OLD.status = 'draft' AND NEW.status NOT IN ('draft', 'approved')) THEN
            RAISE EXCEPTION 'Invalid message transition: draft cannot transition directly to % (must transition to approved first)', NEW.status;
        END IF;

        IF (OLD.status = 'approved' AND NEW.status NOT IN ('approved', 'sent')) THEN
            RAISE EXCEPTION 'Invalid message transition: approved cannot revert to %', NEW.status;
        END IF;

        IF (OLD.status = 'draft' AND NEW.status = 'draft') THEN
            IF (NEW.approved_at IS NOT NULL OR NEW.approved_by IS NOT NULL OR
                NEW.sent_at IS NOT NULL OR NEW.sent_by IS NOT NULL OR NEW.sent_copy IS NOT NULL) THEN
                RAISE EXCEPTION 'Draft messages cannot contain approval or sending metadata.';
            END IF;
        END IF;

        IF (OLD.status = 'draft' AND NEW.status = 'approved') THEN
            IF (auth.uid() IS NULL) THEN
                RAISE EXCEPTION 'Authentication required to approve an outreach message.';
            END IF;

            NEW.approved_by = auth.uid();
            NEW.approved_at = clock_timestamp();

            IF (NEW.sent_at IS NOT NULL OR NEW.sent_by IS NOT NULL OR NEW.sent_copy IS NOT NULL) THEN
                RAISE EXCEPTION 'Sending metadata cannot be pre-populated during message approval.';
            END IF;
        END IF;

        IF (OLD.status = 'approved' AND NEW.status = 'approved') THEN
            IF (NEW.body IS DISTINCT FROM OLD.body) THEN
                RAISE EXCEPTION 'Approved message body is locked and cannot be edited. Create a new draft if content must change.';
            END IF;

            IF (NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.approved_by IS DISTINCT FROM OLD.approved_by) THEN
                RAISE EXCEPTION 'approved_at and approved_by cannot be modified after approval.';
            END IF;

            IF (NEW.sent_at IS NOT NULL OR NEW.sent_by IS NOT NULL OR NEW.sent_copy IS NOT NULL) THEN
                RAISE EXCEPTION 'Sending metadata cannot be populated while message remains in approved status.';
            END IF;
        END IF;

        IF (OLD.status = 'approved' AND NEW.status = 'sent') THEN
            IF (auth.uid() IS NULL) THEN
                RAISE EXCEPTION 'Authentication required to mark an outreach message as sent.';
            END IF;

            IF (NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.approved_by IS DISTINCT FROM OLD.approved_by) THEN
                RAISE EXCEPTION 'approved_at and approved_by cannot be altered when marking as sent.';
            END IF;

            IF (NEW.body IS DISTINCT FROM OLD.body) THEN
                RAISE EXCEPTION 'Approved message body cannot be modified during dispatch.';
            END IF;

            IF (NEW.sent_copy IS NULL OR btrim(NEW.sent_copy) = '') THEN
                RAISE EXCEPTION 'sent_copy must be non-null and non-empty after trimming whitespace.';
            END IF;

            NEW.sent_by = auth.uid();
            NEW.sent_at = clock_timestamp();
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

CREATE OR REPLACE FUNCTION public.admin_delete_outreach_records(
    p_scope TEXT,
    p_brand_id UUID DEFAULT NULL,
    p_record_ids UUID[] DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
    v_org_id UUID;
    v_target_ids UUID[];
    v_deleted_count INT := 0;
BEGIN
    SELECT om.organization_id INTO v_org_id
    FROM public.organization_members om
    WHERE om.user_id = auth.uid()
      AND om.role = 'admin'
    LIMIT 1;

    IF auth.uid() IS NULL OR v_org_id IS NULL THEN
        RAISE EXCEPTION 'Administrator authorization required.';
    END IF;

    IF p_scope = 'selected' THEN
        IF p_record_ids IS NULL OR cardinality(p_record_ids) = 0 THEN
            RETURN jsonb_build_object('deleted_count', 0);
        END IF;

        SELECT COALESCE(array_agg(r.id), ARRAY[]::UUID[])
        INTO v_target_ids
        FROM public.outreach_records r
        WHERE r.organization_id = v_org_id
          AND r.id = ANY(p_record_ids);
    ELSIF p_scope = 'brand' THEN
        IF p_brand_id IS NULL THEN
            RAISE EXCEPTION 'Brand workspace ID is required for brand-scoped clear.';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM public.brands b
            WHERE b.id = p_brand_id AND b.organization_id = v_org_id
        ) THEN
            RAISE EXCEPTION 'Brand workspace not found in your organization.';
        END IF;

        SELECT COALESCE(array_agg(r.id), ARRAY[]::UUID[])
        INTO v_target_ids
        FROM public.outreach_records r
        WHERE r.organization_id = v_org_id
          AND r.brand_id = p_brand_id;
    ELSIF p_scope = 'all' THEN
        SELECT COALESCE(array_agg(r.id), ARRAY[]::UUID[])
        INTO v_target_ids
        FROM public.outreach_records r
        WHERE r.organization_id = v_org_id;
    ELSE
        RAISE EXCEPTION 'Invalid deletion scope: %', COALESCE(p_scope, 'NULL');
    END IF;

    IF v_target_ids IS NULL OR cardinality(v_target_ids) = 0 THEN
        RETURN jsonb_build_object('deleted_count', 0);
    END IF;

    -- Enable cascading deletion of historical sent messages strictly within this transaction
    PERFORM set_config('cogniflow.admin_clear_outreach', '1', true);

    DELETE FROM public.outreach_messages m
    WHERE m.organization_id = v_org_id
      AND m.outreach_record_id = ANY(v_target_ids);

    DELETE FROM public.ai_generations g
    WHERE g.organization_id = v_org_id
      AND g.outreach_record_id = ANY(v_target_ids);

    DELETE FROM public.audit_logs a
    WHERE a.organization_id = v_org_id
      AND a.entity_type = 'outreach_records'
      AND a.entity_id = ANY(v_target_ids);

    DELETE FROM public.outreach_records r
    WHERE r.organization_id = v_org_id
      AND r.id = ANY(v_target_ids);

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    RETURN jsonb_build_object('deleted_count', v_deleted_count);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.admin_delete_outreach_records(TEXT, UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_outreach_records(TEXT, UUID, UUID[]) TO authenticated;

COMMIT;
