-- Secure RPC: check if a phone number already exists in profiles.
-- SECURITY DEFINER so anon users can call it without direct table access.
CREATE OR REPLACE FUNCTION public.phone_exists(p_phone text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE phone IS NOT NULL AND trim(phone) = trim(p_phone)
  );
$$;

GRANT EXECUTE ON FUNCTION public.phone_exists(text) TO anon, authenticated;
