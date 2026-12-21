/*
# Revoke authenticated EXECUTE from handle_new_user trigger function

handle_new_user() is a SECURITY DEFINER trigger function fired by an
AFTER INSERT trigger on auth.users. It must not be callable by any API
role (anon or authenticated) via /rest/v1/rpc. The trigger fires with
the table owner's privileges, so revoking authenticated execute does not
break new-user profile creation.
*/

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;