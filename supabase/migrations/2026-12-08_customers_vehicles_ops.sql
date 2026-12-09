-- Crisp Coat: customers + vehicles, repeat bookings, inventory, mileage and settings.
-- Run once in Supabase > SQL editor, AFTER schema.sql. Safe to run again (everything is "if not exists"
-- or "create or replace"). It only adds tables and columns; the live site keeps working while it runs.

-- ---------- Customers and their vehicles ----------
create table if not exists customers (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name       text not null,
  phone      text,                 -- stored as +1XXXXXXXXXX
  email      text,
  address    text,
  town       text,
  lat        double precision,
  lng        double precision,
  notes      text
);
create unique index if not exists customers_phone_key on customers(phone) where phone is not null;

create table if not exists vehicles (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  customer_id uuid references customers(id) on delete cascade,
  year        int,
  make        text,
  model       text,
  trim        text,
  size        text check (size in ('sedan','mid','suv')),
  color       text,
  plate       text,
  vin         text,
  specs       jsonb not null default '{}'::jsonb,   -- engine, drive, body, mpg ... from EPA / NHTSA
  notes       text
);
create index if not exists vehicles_customer on vehicles(customer_id);

-- ---------- Repeat bookings ----------
create table if not exists booking_series (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  active        boolean not null default true,
  every_weeks   int not null check (every_weeks between 1 and 8),
  hour          numeric not null check (hour between 0 and 23.5 and hour * 2 = floor(hour * 2)),
  start_day     date not null,
  end_day       date,                 -- null = keeps going
  booked_through date,                -- last date we've put on the calendar
  skipped       jsonb not null default '[]'::jsonb,   -- dates that were already taken or blocked
  template      jsonb not null        -- the booking fields copied onto every visit
);

-- New booking columns (old rows keep working; the trigger below fills pkg/scope for them)
alter table bookings add column if not exists customer_id uuid references customers(id) on delete set null;
alter table bookings add column if not exists vehicle_id  uuid references vehicles(id)  on delete set null;
alter table bookings add column if not exists series_id   uuid references booking_series(id) on delete set null;
alter table bookings add column if not exists pkg   text;   -- mini | plus | premium | ceramic | other
alter table bookings add column if not exists scope text;   -- full | ext | int
alter table bookings add column if not exists lat double precision;
alter table bookings add column if not exists lng double precision;
create index if not exists bookings_customer on bookings(customer_id);
create index if not exists bookings_series   on bookings(series_id);

-- ---------- Inventory ----------
create table if not exists products (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  name           text not null,
  category       text,
  unit           text not null default 'oz',
  container_size numeric,             -- e.g. 128 (oz in a gallon jug)
  container_cost numeric,             -- what one jug costs
  on_hand        numeric not null default 0,   -- in units
  reorder_at     numeric,
  side           text not null default 'ext' check (side in ('ext','int','any')),
  -- amount used per job, by package and vehicle size; a package that's missing or 0 doesn't use it
  -- e.g. {"mini": {"sedan": 1, "mid": 1.5, "suv": 2}, "premium": {"sedan": 2, "mid": 2.5, "suv": 3}}
  amounts        jsonb not null default '{}'::jsonb,
  active         boolean not null default true,
  notes          text
);

-- What each finished job actually used (snapshot of amount + price at the time)
create table if not exists job_usage (
  id          bigserial primary key,
  booking_ref text not null references bookings(ref) on delete cascade,
  product_id  uuid references products(id) on delete set null,
  name        text not null,
  unit        text,
  amount      numeric not null,
  unit_cost   numeric not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists job_usage_ref on job_usage(booking_ref);

-- ---------- Mileage ----------
create table if not exists mileage_log (
  id         bigserial primary key,
  created_at timestamptz not null default now(),
  day        date not null,
  miles      numeric not null check (miles >= 0),
  mpg        numeric,
  fuel_price numeric,
  fuel_cost  numeric,
  legs       jsonb not null default '{}'::jsonb,  -- { booking ref: miles driven to reach it }
  source     text not null default 'manual' check (source in ('manual','route')),
  notes      text
);
create index if not exists mileage_day on mileage_log(day);

-- ---------- Settings (home base, fuel) ----------
create table if not exists settings (
  key   text primary key,
  value jsonb not null
);
insert into settings(key, value) values
  ('base', '{"address": "Beaumont, CA", "lat": 33.9295, "lng": -116.9773}'),
  ('fuel', '{"mpg": 18, "price": 4.75}')
on conflict (key) do nothing;

-- ---------- Security ----------
alter table customers      enable row level security;
alter table vehicles       enable row level security;
alter table booking_series enable row level security;
alter table products       enable row level security;
alter table job_usage      enable row level security;
alter table mileage_log    enable row level security;
alter table settings       enable row level security;

do $$ begin
  create policy staff_customers on customers      for all using (is_staff()) with check (is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy staff_vehicles  on vehicles       for all using (is_staff()) with check (is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy staff_series    on booking_series for all using (is_staff()) with check (is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy staff_products  on products       for all using (is_staff()) with check (is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy staff_usage     on job_usage      for all using (is_staff()) with check (is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy staff_mileage   on mileage_log    for all using (is_staff()) with check (is_staff());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy staff_settings  on settings       for all using (is_staff()) with check (is_staff());
exception when duplicate_object then null; end $$;

grant all on all tables    in schema public to authenticated, service_role;
grant all on all sequences in schema public to authenticated, service_role;

-- Only staff (logged in) or the booking functions (service key) may call the functions below.
create or replace function can_book() returns boolean language sql stable as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role' or is_staff();
$$;

-- Which package and side a booking is, also for rows saved before these columns existed
create or replace function booking_pkg(b bookings) returns text language sql immutable as $$
  select coalesce(b.pkg, case
    when lower(split_part(b.service, ' · ', 1)) in ('mini','plus','premium') then lower(split_part(b.service, ' · ', 1))
    when b.service ilike '%ceramic%' or b.service ilike '%correction%' then 'ceramic'
    else 'other' end);
$$;
create or replace function booking_scope(b bookings) returns text language sql immutable as $$
  select coalesce(b.scope, case
    when b.service ilike '%exterior only%' then 'ext'
    when b.service ilike '%interior only%' then 'int'
    else 'full' end);
$$;

-- ---------- Chemicals come off the shelf when a job is marked done (and go back if it's undone) ----------
create or replace function bookings_usage() returns trigger language plpgsql security definer set search_path = public as $$
declare p products; amt numeric; pk text; sc text;
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    pk := booking_pkg(new); sc := booking_scope(new);
    for p in select * from products where active
      and (side = 'any' or (side = 'ext' and sc in ('full','ext')) or (side = 'int' and sc in ('full','int')))
    loop
      amt := nullif(p.amounts -> pk ->> coalesce(new.size, 'sedan'), '')::numeric;
      if coalesce(amt, 0) > 0 then
        insert into job_usage(booking_ref, product_id, name, unit, amount, unit_cost)
        values (new.ref, p.id, p.name, p.unit, amt,
                case when coalesce(p.container_size, 0) > 0 then coalesce(p.container_cost, 0) / p.container_size else 0 end);
        update products set on_hand = on_hand - amt where id = p.id;
      end if;
    end loop;
  elsif old.status = 'done' and new.status is distinct from 'done' then
    update products pr set on_hand = pr.on_hand + u.total
      from (select product_id, sum(amount) total from job_usage where booking_ref = new.ref group by product_id) u
      where pr.id = u.product_id;
    delete from job_usage where booking_ref = new.ref;
  end if;
  return new;
end $$;
drop trigger if exists bookings_usage on bookings;
create trigger bookings_usage after update of status on bookings for each row execute function bookings_usage();

-- ---------- Put a repeat series on the calendar up to `through` (default about 6 months out) ----------
create or replace function extend_series(sid uuid default null, through date default null)
returns int language plpgsql security definer set search_path = public as $$
declare s booking_series; d date; t jsonb; made int := 0; last_d date; skip jsonb;
begin
  if not can_book() then raise exception 'not allowed'; end if;
  for s in select * from booking_series where active and (sid is null or id = sid) loop
    t := s.template; skip := s.skipped;
    d := case when s.booked_through is null then s.start_day else s.booked_through + 7 * s.every_weeks end;
    last_d := least(coalesce(through, current_date + 183), coalesce(s.end_day, 'infinity'::date));
    while d <= last_d loop
      if exists (select 1 from blocks where day = d and (hour is null or hour = s.hour))
         or exists (select 1 from bookings where day = d and hour = s.hour and status <> 'cancelled') then
        skip := skip || to_jsonb(d::text);
      else
        insert into bookings(ref, day, hour, status, service, size, quoted, pkg, scope, name, phone, email, address, town,
                             vehicle, notes, source, customer_id, vehicle_id, series_id, lat, lng, terms_version, terms_accepted_at)
        values ('CC-' || upper(substr(md5(gen_random_uuid()::text), 1, 5)), d, s.hour,
                coalesce(t->>'status', 'confirmed'), coalesce(t->>'service', 'Detail'), t->>'size', (t->>'quoted')::numeric,
                t->>'pkg', t->>'scope', t->>'name', t->>'phone', t->>'email', t->>'address', t->>'town',
                t->>'vehicle', t->>'notes', coalesce(t->>'source', 'repeat'),
                (t->>'customer_id')::uuid, (t->>'vehicle_id')::uuid, s.id,
                (t->>'lat')::double precision, (t->>'lng')::double precision,
                t->>'terms_version', (t->>'terms_accepted_at')::timestamptz);
        made := made + 1;
      end if;
      update booking_series set booked_through = d, skipped = skip where id = s.id;
      d := d + 7 * s.every_weeks;
    end loop;
  end loop;
  return made;
end $$;

-- ---------- One booking (optionally repeating), with its customer and vehicle ----------
-- Used by the public booking function (service key) and the staff "New appointment" form.
-- j: { day, hour, service, size, pkg, scope, quoted, name, phone, email, address, town, notes, status,
--      source, terms_version, customer_id?, vehicle: { id?, year, make, model, trim, size, specs, vin, color },
--      repeat_weeks?, repeat_until? }
create or replace function book_job(j jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare cid uuid := nullif(j->>'customer_id', '')::uuid; vid uuid; v jsonb := coalesce(j->'vehicle', '{}'::jsonb);
        ref text := coalesce(nullif(j->>'ref', ''), 'CC-' || upper(substr(md5(gen_random_uuid()::text), 1, 5)));
        vlabel text; sid uuid; made int := 0; weeks int := nullif(j->>'repeat_weeks', '')::int; tpl jsonb; skipped_out jsonb := '[]';
begin
  if not can_book() then raise exception 'not allowed'; end if;

  -- customer: the id staff picked, else match on phone, else new
  if cid is null and nullif(j->>'phone', '') is not null then
    select id into cid from customers where phone = j->>'phone';
  end if;
  if cid is null then
    insert into customers(name, phone, email, address, town) values (j->>'name', nullif(j->>'phone', ''), nullif(j->>'email', ''), j->>'address', j->>'town')
    returning id into cid;
  else
    update customers set
      name = coalesce(nullif(j->>'name', ''), name), email = coalesce(nullif(j->>'email', ''), email),
      address = coalesce(nullif(j->>'address', ''), address), town = coalesce(nullif(j->>'town', ''), town),
      lat = case when nullif(j->>'address', '') is not null and j->>'address' is distinct from address then null else lat end,
      lng = case when nullif(j->>'address', '') is not null and j->>'address' is distinct from address then null else lng end
    where id = cid;
  end if;

  -- vehicle: the id staff picked, else same year/make/model on this customer, else new
  vid := nullif(v->>'id', '')::uuid;
  if vid is null and nullif(v->>'make', '') is not null then
    select id into vid from vehicles where customer_id = cid and lower(make) = lower(v->>'make')
      and lower(coalesce(model, '')) = lower(coalesce(v->>'model', '')) and coalesce(year, 0) = coalesce((v->>'year')::int, 0)
      order by created_at desc limit 1;
    if vid is null then
      insert into vehicles(customer_id, year, make, model, trim, size, specs, vin, color)
      values (cid, nullif(v->>'year', '')::int, v->>'make', v->>'model', nullif(v->>'trim', ''), nullif(v->>'size', ''),
              coalesce(v->'specs', '{}'::jsonb), nullif(v->>'vin', ''), nullif(v->>'color', ''))
      returning id into vid;
    elsif v ? 'specs' and v->'specs' <> '{}'::jsonb then
      update vehicles set specs = v->'specs', trim = coalesce(nullif(v->>'trim', ''), trim) where id = vid;
    end if;
  end if;
  if vid is not null then
    select concat_ws(' ', year, make, model) into vlabel from vehicles where id = vid;
  end if;
  vlabel := coalesce(nullif(vlabel, ''), nullif(j->>'vehicle', ''));

  tpl := jsonb_build_object('service', j->>'service', 'size', j->>'size', 'quoted', j->'quoted', 'pkg', j->>'pkg', 'scope', j->>'scope',
    'name', j->>'name', 'phone', j->>'phone', 'email', nullif(j->>'email', ''), 'address', j->>'address', 'town', j->>'town',
    'vehicle', vlabel, 'notes', nullif(j->>'notes', ''), 'customer_id', cid, 'vehicle_id', vid,
    'status', coalesce(j->>'status', 'new'), 'source', coalesce(j->>'source', 'website'),
    'terms_version', j->>'terms_version', 'terms_accepted_at', case when j ? 'terms_version' then now() end);

  if weeks is not null then
    insert into booking_series(every_weeks, hour, start_day, end_day, booked_through, template)
    values (weeks, (j->>'hour')::numeric, (j->>'day')::date, nullif(j->>'repeat_until', '')::date, (j->>'day')::date,
            tpl || jsonb_build_object('status', 'confirmed', 'source', 'repeat'))
    returning id into sid;
  end if;

  -- the first visit: fails with unique_violation (23505) if the time was just taken
  insert into bookings(ref, day, hour, status, service, size, quoted, pkg, scope, name, phone, email, address, town, vehicle, notes,
                       source, customer_id, vehicle_id, series_id, terms_version, terms_accepted_at)
  values (ref, (j->>'day')::date, (j->>'hour')::numeric, tpl->>'status', tpl->>'service', tpl->>'size', (tpl->>'quoted')::numeric,
          tpl->>'pkg', tpl->>'scope', tpl->>'name', tpl->>'phone', tpl->>'email', tpl->>'address', tpl->>'town', vlabel, tpl->>'notes',
          tpl->>'source', cid, vid, sid, tpl->>'terms_version', (tpl->>'terms_accepted_at')::timestamptz);

  if sid is not null then
    made := extend_series(sid);
    select bs.skipped into skipped_out from booking_series bs where bs.id = sid;
  end if;
  return jsonb_build_object('ref', ref, 'customer_id', cid, 'vehicle_id', vid, 'series_id', sid, 'repeats_booked', made, 'repeats_skipped', skipped_out);
end $$;

-- Stop a series: no new visits, and cancel the ones still ahead (after `from_day`)
create or replace function end_series(sid uuid, from_day date default current_date) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_staff() then raise exception 'not allowed'; end if;
  update booking_series set active = false, end_day = from_day where id = sid;
  update bookings set status = 'cancelled' where series_id = sid and day > from_day and status in ('new','confirmed');
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function book_job(jsonb), extend_series(uuid, date), end_series(uuid, date) from public, anon;
grant execute on function book_job(jsonb), extend_series(uuid, date), end_series(uuid, date) to authenticated, service_role;

-- ---------- Link bookings made before this update to customer records (matched by phone number) ----------
with norm as (
  select '+1' || right(regexp_replace(phone, '\D', '', 'g'), 10) as ph, name, email, address, town, created_at
  from bookings where customer_id is null and length(regexp_replace(phone, '\D', '', 'g')) >= 10
), latest as (
  select distinct on (ph) ph, name, email, address, town from norm order by ph, created_at desc
)
insert into customers(name, phone, email, address, town)
select name, ph, nullif(email, ''), address, town from latest
on conflict (phone) where phone is not null do nothing;

update bookings b set customer_id = c.id from customers c
where b.customer_id is null and length(regexp_replace(b.phone, '\D', '', 'g')) >= 10
  and c.phone = '+1' || right(regexp_replace(b.phone, '\D', '', 'g'), 10);


-- ---------- Half-hour start times: 6:00, 6:30, 7:00 ... 5:00 pm ----------
-- hour 6.5 = 6:30. Whole hours stay as they are, so existing bookings don't change.
alter table bookings     alter column hour  type numeric   using hour::numeric;
alter table blocks       alter column hour  type numeric   using hour::numeric;
alter table weekly_hours alter column hours type numeric[] using hours::numeric[];
alter table weekly_hours alter column hours set default '{6,6.5,7,7.5,8,8.5,9,9.5,10,10.5,11,11.5,12,12.5,13,13.5,14,14.5,15,15.5,16,16.5,17}';
do $$ begin
  alter table bookings add constraint bookings_half_hour check (hour * 2 = floor(hour * 2));
exception when duplicate_object then null; end $$;
-- Days still on the original every-2-hours default get every 30 minutes, 6:00 am to 5:00 pm
update weekly_hours set hours = '{6,6.5,7,7.5,8,8.5,9,9.5,10,10.5,11,11.5,12,12.5,13,13.5,14,14.5,15,15.5,16,16.5,17}' where hours = '{6,8,10,12,14}';
-- How long a booking holds the calendar: other customers can't start within this many hours of it
insert into settings(key, value) values ('booking', '{"gap": 2}') on conflict (key) do nothing;
