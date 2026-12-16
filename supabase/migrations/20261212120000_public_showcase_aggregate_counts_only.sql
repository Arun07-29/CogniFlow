BEGIN;

CREATE OR REPLACE FUNCTION public.get_public_showcase_data()
RETURNS pg_catalog.jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    target_org_id pg_catalog.uuid;
BEGIN
    SELECT o.id
    INTO target_org_id
    FROM public.organizations AS o
    WHERE o.slug = 'cogniflow-agency'
    LIMIT 1;

    RETURN pg_catalog.jsonb_build_object(
        'total_creators',
        (
            SELECT pg_catalog.count(*)::pg_catalog.integer
            FROM public.influencers AS i
            WHERE i.organization_id = target_org_id
        ),
        'total_brands',
        (
            SELECT pg_catalog.count(*)::pg_catalog.integer
            FROM public.brands AS b
            WHERE b.organization_id = target_org_id
        ),
        'total_campaigns',
        (
            SELECT pg_catalog.count(*)::pg_catalog.integer
            FROM public.campaigns AS c
            WHERE c.organization_id = target_org_id
        ),
        'active_campaigns',
        (
            SELECT pg_catalog.count(*)::pg_catalog.integer
            FROM public.campaigns AS c
            WHERE c.organization_id = target_org_id
              AND c.status = 'active'
        ),
        'completed_campaigns',
        (
            SELECT pg_catalog.count(*)::pg_catalog.integer
            FROM public.campaigns AS c
            WHERE c.organization_id = target_org_id
              AND c.status = 'completed'
        ),
        'total_outreach_records',
        (
            SELECT pg_catalog.count(*)::pg_catalog.integer
            FROM public.outreach_records AS r
            WHERE r.organization_id = target_org_id
        ),
        'completed_outreach_records',
        (
            SELECT pg_catalog.count(*)::pg_catalog.integer
            FROM public.outreach_records AS r
            WHERE r.organization_id = target_org_id
              AND (
                  r.status IN ('sent', 'seen', 'replied', 'interested', 'not_interested', 'follow_up_needed', 'collaborating')
                  OR EXISTS (
                      SELECT 1
                      FROM public.outreach_messages AS m
                      WHERE m.outreach_record_id = r.id
                        AND m.organization_id = target_org_id
                        AND m.status = 'sent'
                        AND m.sent_at IS NOT NULL
                  )
              )
        )
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_public_showcase_data()
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_showcase_data()
    TO anon, authenticated;

COMMIT;
