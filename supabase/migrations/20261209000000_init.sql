-- TerminAI initial schema (context doc, section 10).
-- Every business is a tenant. Row Level Security makes each business see only its own rows.

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Tenancy
-- ---------------------------------------------------------------------------

create table businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  industry_template text not null default 'general'
    check (industry_template in ('beauty', 'trades', 'vet', 'general')),
  timezone text not null default 'Europe/Warsaw',
  address text,
  service_area jsonb,
  settings jsonb not null default '{}',
  ai_settings jsonb not null default '{"autonomy": 1}',
  plan text not null default 'trial',
  created_at timestamptz not null default now()
);

create table business_members (
  business_id uuid not null references businesses (id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('owner', 'staff', 'reception')),
  display_name text,
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

-- True when the signed-in user belongs to the business. SECURITY DEFINER so policies on
-- business_members itself do not recurse.
create function is_member(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from business_members m where m.business_id = b and m.user_id = auth.uid());
$$;

create table staff_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  user_id uuid,
  name text not null,
  color text,
  -- {"1": [["08:00","17:00"]], ...} keyed by weekday, 0 = Sunday
  working_hours jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  name text not null,
  duration_min int not null check (duration_min > 0),
  duration_variants jsonb,
  buffer_before int not null default 0 check (buffer_before >= 0),
  buffer_after int not null default 0 check (buffer_after >= 0),
  on_site boolean not null default false,
  price_type text not null default 'fixed' check (price_type in ('fixed', 'from', 'range', 'quote', 'free')),
  price_min numeric(10, 2),
  price_max numeric(10, 2),
  requires_approval boolean not null default false,
  requires_deposit boolean not null default false,
  ai_notes text,
  active boolean not null default true
);

-- ---------------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------------

create table clients (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  name text not null,
  notes text,
  ai_notes text,
  tags text[] not null default '{}',
  preferred_channel text,
  language text not null default 'pl',
  is_private_contact boolean not null default false,
  is_blocked boolean not null default false,
  no_show_count int not null default 0,
  marketing_consent boolean not null default false,
  created_from text,
  created_at timestamptz not null default now()
);

create table client_identities (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients (id) on delete cascade,
  business_id uuid not null references businesses (id) on delete cascade,
  channel text not null check (channel in ('sms', 'email', 'whatsapp', 'messenger', 'instagram', 'web_form', 'phone')),
  address text not null,
  verified boolean not null default false,
  unique (business_id, channel, address)
);

create table consents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients (id) on delete cascade,
  business_id uuid not null references businesses (id) on delete cascade,
  type text not null check (type in ('marketing_sms', 'marketing_email', 'data_processing')),
  granted_at timestamptz not null default now(),
  source text not null,
  withdrawn_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Calendar
-- ---------------------------------------------------------------------------

create table jobs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  client_id uuid references clients (id) on delete set null,
  title text not null,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'done', 'cancelled')),
  stages jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table appointments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  staff_id uuid not null references staff_members (id) on delete cascade,
  client_id uuid references clients (id) on delete set null,
  job_id uuid references jobs (id) on delete set null,
  service_ids uuid[] not null default '{}',
  kind text not null default 'visit' check (kind in ('job', 'visit', 'block')),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- hold = tentatively reserved while waiting for the client; expires at hold_expires_at.
  status text not null default 'confirmed'
    check (status in ('hold', 'tentative', 'confirmed', 'done', 'cancelled', 'no_show', 'expired')),
  source text not null default 'owner' check (source in ('owner', 'ai', 'booking_page', 'import', 'google_calendar')),
  hold_expires_at timestamptz,
  -- Short visits may still be booked during this block (e.g. drying day between job stages).
  transparent boolean not null default false,
  price_estimate numeric(10, 2),
  location text,
  notes text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (status <> 'hold' or hold_expires_at is not null),
  -- Double-booking protection (section 9.3): two blocking appointments for one staff member can
  -- never overlap, even if the owner and the AI book the same minute at the same time.
  -- Expired holds are moved to status 'expired' by the scheduler before new bookings are made.
  constraint appointments_no_overlap exclude using gist (
    staff_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('hold', 'tentative', 'confirmed') and not transparent)
);

create index appointments_business_time on appointments (business_id, starts_at);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references appointments (id) on delete cascade,
  business_id uuid not null references businesses (id) on delete cascade,
  type text not null check (type in ('confirmation', 'reminder_24h', 'reminder_2h', 'follow_up')),
  send_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'sent', 'failed', 'cancelled'))
);

-- ---------------------------------------------------------------------------
-- Inbox and AI
-- ---------------------------------------------------------------------------

create table channels (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  type text not null check (type in ('sms', 'email', 'whatsapp', 'messenger', 'instagram', 'web_form')),
  config jsonb not null default '{}',
  -- Reference to a secret in Supabase Vault, never the secret itself.
  credentials_ref text,
  -- null = follow the business-wide autonomy level
  autonomy smallint check (autonomy between 0 and 3),
  status text not null default 'active' check (status in ('active', 'paused', 'error')),
  last_sync_at timestamptz
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  client_id uuid references clients (id) on delete set null,
  channel_id uuid not null references channels (id) on delete cascade,
  status text not null default 'needs_owner'
    check (status in ('needs_owner', 'ai_replied', 'owner_replied', 'skipped', 'closed')),
  intent text,
  urgency text check (urgency in ('low', 'normal', 'high')),
  summary text,
  assigned_to uuid,
  last_message_at timestamptz,
  -- Meta 24-hour customer service window.
  window_expires_at timestamptz
);

create index conversations_business_recent on conversations (business_id, last_message_at desc);

create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations (id) on delete cascade,
  business_id uuid not null references businesses (id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  author text not null check (author in ('client', 'owner', 'ai', 'system')),
  body text not null,
  attachments jsonb not null default '[]',
  -- Channel-side id; makes webhook retries idempotent (section 9.4).
  external_id text,
  status text not null default 'received'
    check (status in ('received', 'queued', 'sent', 'delivered', 'failed', 'cancelled')),
  sent_at timestamptz not null default now(),
  unique (business_id, external_id)
);

create table ai_drafts (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations (id) on delete cascade,
  business_id uuid not null references businesses (id) on delete cascade,
  proposed_actions jsonb not null default '[]',
  draft_text text not null,
  confidence real check (confidence between 0 and 1),
  rationale text,
  model text,
  tokens_in int,
  tokens_out int,
  cost numeric(10, 6),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'edited', 'rejected', 'auto_sent', 'expired')),
  reject_reason text,
  reviewed_by uuid,
  edit_diff jsonb,
  created_at timestamptz not null default now()
);

create table rules (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  scope jsonb not null default '{}',
  condition jsonb not null default '{}',
  action jsonb not null default '{}',
  -- Locked rules (e.g. complaints always go to the owner) cannot be switched off.
  locked boolean not null default false,
  enabled boolean not null default true,
  check (enabled or not locked)
);

create table style_guides (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses (id) on delete cascade,
  version int not null,
  content jsonb not null,
  approved_at timestamptz,
  unique (business_id, version)
);

create table audit_log (
  id bigint generated always as identity primary key,
  business_id uuid not null references businesses (id) on delete cascade,
  actor text not null check (actor in ('user', 'ai', 'system')),
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index audit_log_business_recent on audit_log (business_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table businesses enable row level security;
create policy businesses_member on businesses for all using (is_member(id)) with check (is_member(id));

alter table business_members enable row level security;
create policy members_read on business_members for select using (is_member(business_id));

do $$
declare t text;
begin
  foreach t in array array[
    'staff_members', 'services', 'clients', 'client_identities', 'consents', 'jobs', 'appointments',
    'reminders', 'channels', 'conversations', 'messages', 'ai_drafts', 'rules', 'style_guides'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format(
      'create policy %I on %I for all using (is_member(business_id)) with check (is_member(business_id))',
      t || '_member', t
    );
  end loop;
end $$;

-- The audit log is append-only for members: no updates or deletes.
alter table audit_log enable row level security;
create policy audit_log_read on audit_log for select using (is_member(business_id));
create policy audit_log_append on audit_log for insert with check (is_member(business_id));
