BEGIN;

ALTER FUNCTION public.get_public_showcase_data()
    RENAME TO get_public_showcase_data_before_creation_date_progress;

REVOKE ALL ON FUNCTION public.get_public_showcase_data_before_creation_date_progress()
    FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_showcase_data_before_creation_date_progress()
    FROM anon;
REVOKE ALL ON FUNCTION public.get_public_showcase_data_before_creation_date_progress()
    FROM authenticated;

CREATE FUNCTION public.get_showcase_date_wise_progress(target_org_id UUID)
RETURNS JSONB
LANGUAGE SQL
STABLE
SET search_path = ''
AS $$
    WITH overall_added AS (
        SELECT
            (i.created_at AT TIME ZONE 'UTC')::DATE AS activity_date,
            COUNT(*)::INTEGER AS added_count,
            0::INTEGER AS completed_count
        FROM public.influencers i
        WHERE i.organization_id = target_org_id
        GROUP BY (i.created_at AT TIME ZONE 'UTC')::DATE
    ),
    overall_completed AS (
        SELECT
            (i.created_at AT TIME ZONE 'UTC')::DATE AS activity_date,
            0::INTEGER AS added_count,
            COUNT(DISTINCT i.id)::INTEGER AS completed_count
        FROM public.outreach_records r
        INNER JOIN public.influencers i
            ON i.id = r.influencer_id
           AND i.organization_id = target_org_id
        WHERE r.organization_id = target_org_id
          AND (
              r.status IN (
                  'sent',
                  'seen',
                  'replied',
                  'interested',
                  'not_interested',
                  'follow_up_needed',
                  'collaborating'
              )
              OR EXISTS (
                  SELECT 1
                  FROM public.outreach_messages m
                  WHERE m.outreach_record_id = r.id
                    AND m.organization_id = target_org_id
                    AND m.status = 'sent'
                    AND m.sent_at IS NOT NULL
              )
          )
        GROUP BY (i.created_at AT TIME ZONE 'UTC')::DATE
    ),
    overall_daily AS (
        SELECT
            activity_date,
            SUM(added_count)::INTEGER AS influencers_added,
            SUM(completed_count)::INTEGER AS outreach_completed
        FROM (
            SELECT * FROM overall_added
            UNION ALL
            SELECT * FROM overall_completed
        ) counts
        GROUP BY activity_date
    ),
    brand_added AS (
        SELECT
            b.name AS brand_name,
            (i.created_at AT TIME ZONE 'UTC')::DATE AS activity_date,
            COUNT(DISTINCT i.id)::INTEGER AS added_count,
            0::INTEGER AS completed_count
        FROM public.brand_influencers bi
        INNER JOIN public.influencers i
            ON i.id = bi.influencer_id
           AND i.organization_id = target_org_id
        INNER JOIN public.brands b
            ON b.id = bi.brand_id
           AND b.organization_id = target_org_id
        WHERE bi.organization_id = target_org_id
          AND bi.status = 'active'
        GROUP BY b.name, (i.created_at AT TIME ZONE 'UTC')::DATE
    ),
    brand_completed AS (
        SELECT
            b.name AS brand_name,
            (i.created_at AT TIME ZONE 'UTC')::DATE AS activity_date,
            0::INTEGER AS added_count,
            COUNT(DISTINCT i.id)::INTEGER AS completed_count
        FROM public.outreach_records r
        INNER JOIN public.brand_influencers bi
            ON bi.id = r.brand_influencer_id
           AND bi.organization_id = target_org_id
           AND bi.status = 'active'
        INNER JOIN public.influencers i
            ON i.id = r.influencer_id
           AND i.organization_id = target_org_id
        INNER JOIN public.brands b
            ON b.id = r.brand_id
           AND b.organization_id = target_org_id
        WHERE r.organization_id = target_org_id
          AND (
              r.status IN (
                  'sent',
                  'seen',
                  'replied',
                  'interested',
                  'not_interested',
                  'follow_up_needed',
                  'collaborating'
              )
              OR EXISTS (
                  SELECT 1
                  FROM public.outreach_messages m
                  WHERE m.outreach_record_id = r.id
                    AND m.organization_id = target_org_id
                    AND m.status = 'sent'
                    AND m.sent_at IS NOT NULL
              )
          )
        GROUP BY b.name, (i.created_at AT TIME ZONE 'UTC')::DATE
    ),
    brand_daily AS (
        SELECT
            brand_name,
            activity_date,
            SUM(added_count)::INTEGER AS influencers_added,
            SUM(completed_count)::INTEGER AS outreach_completed
        FROM (
            SELECT * FROM brand_added
            UNION ALL
            SELECT * FROM brand_completed
        ) counts
        GROUP BY brand_name, activity_date
    )
    SELECT jsonb_build_object(
        'date_wise_progress', COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'date', to_char(d.activity_date, 'YYYY-MM-DD'),
                        'influencers_added', d.influencers_added,
                        'outreach_completed', d.outreach_completed
                    ) ORDER BY d.activity_date
                )
                FROM overall_daily d
            ),
            '[]'::JSONB
        ),
        'date_wise_brand_progress', COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'brand_name', d.brand_name,
                        'date', to_char(d.activity_date, 'YYYY-MM-DD'),
                        'influencers_added', d.influencers_added,
                        'outreach_completed', d.outreach_completed
                    ) ORDER BY d.activity_date, d.brand_name
                )
                FROM brand_daily d
            ),
            '[]'::JSONB
        )
    );
$$;

REVOKE ALL ON FUNCTION public.get_showcase_date_wise_progress(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_showcase_date_wise_progress(UUID) FROM anon;
REVOKE ALL ON FUNCTION public.get_showcase_date_wise_progress(UUID) FROM authenticated;

CREATE FUNCTION public.get_public_showcase_data()
RETURNS JSONB AS $$
DECLARE
    target_org_id UUID;
    result JSONB;
BEGIN
    result := public.get_public_showcase_data_before_creation_date_progress();

    SELECT id INTO target_org_id
    FROM public.organizations
    WHERE slug = 'cogniflow-agency'
    LIMIT 1;

    IF target_org_id IS NULL THEN
        RETURN result;
    END IF;

    RETURN result || public.get_showcase_date_wise_progress(target_org_id);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.get_public_showcase_data() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_public_showcase_data() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_public_showcase_data() TO anon, authenticated;

COMMIT;
