-- Outbound delivery state. Status only moves forward. A failure replaces any state and stays.

alter table public.messages
  add column if not exists delivery_status text,
  add column if not exists delivery_error text;

alter table public.messages
  drop constraint if exists messages_delivery_status_check;

alter table public.messages
  add constraint messages_delivery_status_check
  check (delivery_status is null or delivery_status in ('sent', 'delivered', 'read', 'failed'));

comment on column public.messages.delivery_status is
  'Outbound only: sent, delivered, read, or failed. Inbound rows stay null.';

comment on column public.messages.delivery_error is
  'Short reason when delivery_status is failed. Empty otherwise.';

create or replace function public.apply_whatsapp_status(
  p_wa_message_id text,
  p_status text,
  p_error text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_wa_message_id is null or p_status not in ('sent', 'delivered', 'read', 'failed') then
    return;
  end if;

  update public.messages
  set
    delivery_status = case
      when p_status = 'failed' then 'failed'
      when delivery_status = 'failed' then 'failed'
      when delivery_status = 'read' then 'read'
      when delivery_status = 'delivered' and p_status = 'sent' then 'delivered'
      else p_status
    end,
    delivery_error = case
      when p_status = 'failed' then nullif(left(btrim(coalesce(p_error, '')), 300), '')
      else delivery_error
    end
  where wa_message_id = p_wa_message_id
    and direction = 'outbound';
end;
$$;

revoke all on function public.apply_whatsapp_status(text, text, text) from public;
revoke all on function public.apply_whatsapp_status(text, text, text) from anon, authenticated;
grant execute on function public.apply_whatsapp_status(text, text, text) to service_role;
