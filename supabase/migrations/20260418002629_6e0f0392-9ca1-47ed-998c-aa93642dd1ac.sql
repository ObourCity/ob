ALTER TABLE public.profiles ADD COLUMN is_blocked boolean NOT NULL DEFAULT false;

-- Allow admins to update any profile (for blocking)
CREATE POLICY "Admins can update any profile"
ON public.profiles
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));

-- Prevent blocked users from creating ads
CREATE OR REPLACE FUNCTION public.prevent_blocked_user_ads()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.user_id AND is_blocked = true) THEN
    RAISE EXCEPTION 'User is blocked from posting ads';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER block_ads_from_blocked_users
BEFORE INSERT ON public.ads
FOR EACH ROW EXECUTE FUNCTION public.prevent_blocked_user_ads();

-- Prevent blocked users from sending messages
CREATE OR REPLACE FUNCTION public.prevent_blocked_user_messages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_from_admin = false AND EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.sender_id AND is_blocked = true) THEN
    RAISE EXCEPTION 'User is blocked from sending messages';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER block_messages_from_blocked_users
BEFORE INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.prevent_blocked_user_messages();