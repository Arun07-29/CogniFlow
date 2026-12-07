-- ============================================================================
-- CogniFlow — Single Administrator & Workspace Provisioning Script
-- Document Version: 4.2
-- Date: 2026-11-11
-- ============================================================================
--
-- PREREQUISITES & INSTRUCTIONS:
-- 1. In Supabase Dashboard -> Authentication -> Providers -> Email:
--    Ensure "Enable Email Signup" is DISABLED (OFF).
-- 2. In Supabase Dashboard -> Authentication -> Users:
--    Create or invite the administrator user (e.g. admin@cogniflow.internal).
-- 3. In the DO block below:
--    Ensure target_admin_email matches the email used in Step 2.
-- 4. Open Supabase Dashboard -> SQL Editor and execute this entire script.
--
-- GUARANTEES:
-- - Idempotent: Can be safely rerun for the same administrator.
-- - Strictly One Admin: Aborts with an exception if another administrator is already bound.
-- - Pre-seeds the three confirmed brand workspaces: LA GLAMOR, Nukh, and Rinks.
-- ============================================================================

DO $$
DECLARE
    target_admin_email TEXT := 'admin@cogniflow.internal'; -- Set to your administrator user email
    admin_user_id UUID;
    org_id UUID;
    existing_admin_id UUID;
BEGIN
    -- 1. Verify that the administrator user exists in auth.users
    SELECT id INTO admin_user_id 
    FROM auth.users 
    WHERE email = target_admin_email 
    LIMIT 1;

    IF admin_user_id IS NULL THEN
        RAISE EXCEPTION 'User "%" does not exist in auth.users. Create the administrator account via Supabase Auth first with public signup disabled.', target_admin_email;
    END IF;

    -- 2. Create the single agency organization (or retrieve if existing)
    INSERT INTO public.organizations (name, slug)
    VALUES ('CogniFlow Agency', 'cogniflow-agency')
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO org_id;

    -- 3. Strictly enforce exactly one administrator: check if another administrator is already assigned
    SELECT user_id INTO existing_admin_id
    FROM public.organization_members
    WHERE organization_id = org_id AND role = 'admin'
    LIMIT 1;

    IF existing_admin_id IS NOT NULL AND existing_admin_id != admin_user_id THEN
        RAISE EXCEPTION 'A different administrator (user_id %) is already assigned to organization %. CogniFlow MVP enforces strictly one administrator; provisioning a second administrator is rejected.', existing_admin_id, org_id;
    END IF;

    -- 4. Bind the administrator to the organization in organization_members
    -- (Safe and rerunnable for the same administrator without error)
    INSERT INTO public.organization_members (organization_id, user_id, role)
    VALUES (org_id, admin_user_id, 'admin')
    ON CONFLICT (organization_id, user_id) DO NOTHING;

    -- 5. Pre-seed the three brand workspaces
    INSERT INTO public.brands (organization_id, name, slug, industry) VALUES
    (org_id, 'LA GLAMOR', 'la-glamor', 'Fashion & Beauty'),
    (org_id, 'Nukh', 'nukh', 'Food & Lifestyle'),
    (org_id, 'Rinks', 'rinks', 'Sports & Fitness')
    ON CONFLICT (organization_id, slug) DO NOTHING;

    RAISE NOTICE 'Provisioning successfully completed. Organization ID: %, Administrator User ID: %', org_id, admin_user_id;
END $$;
