-- Messages are the WhatsApp record of truth. Clients may only read them.
-- Inbound messages are written by the webhook and outbound ones by the API after
-- Meta accepts the send; both use the service role, which bypasses RLS.

drop policy "team access" on public.messages;

create policy "members read messages" on public.messages
  for select to authenticated
  using ((select private.is_team_member(team_id)));

-- Defence in depth: remove the table privileges too, so a future permissive
-- policy can't silently reopen writes.
revoke insert, update, delete, truncate on public.messages from anon, authenticated;
