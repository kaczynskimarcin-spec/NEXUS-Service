create extension if not exists btree_gist;

create table app_user (
    id            bigint generated always as identity primary key,
    email         text    not null unique check (email = lower(email)),
    password_hash text    not null,
    full_name     text    not null,
    phone         text,
    role          text    not null check (role in ('ADMIN', 'COORDINATOR', 'TECHNICIAN')),
    active        boolean not null,
    work_start    time    not null,
    work_end      time    not null check (work_end > work_start)
);

create table user_skill (
    user_id bigint not null references app_user on delete cascade,
    skill   text   not null,
    primary key (user_id, skill)
);

create table absence (
    id        bigint generated always as identity primary key,
    user_id   bigint not null references app_user,
    starts_on date   not null,
    ends_on   date   not null check (ends_on >= starts_on)
);

create table client (
    id         bigint generated always as identity primary key,
    name       text      not null,
    email      text unique check (email = lower(email)),
    phone      text,
    address    text,
    notes      text,
    created_at timestamp not null
);

create table device (
    id                         bigint generated always as identity primary key,
    client_id                  bigint not null references client,
    category                   text   not null,
    manufacturer               text   not null,
    model                      text,
    serial_number              text,
    location                   text,
    installed_on               date,
    inspection_interval_months integer check (inspection_interval_months > 0),
    next_inspection_on         date,
    -- termin, dla którego wysłano już przypomnienie
    reminder_sent_for          date
);
create index on device (client_id);
create index on device (next_inspection_on);

create table work_order (
    id            bigint generated always as identity primary key,
    version       bigint    not null,
    client_id     bigint    not null references client,
    device_id     bigint references device,
    category      text      not null,
    type          text      not null,
    urgent        boolean   not null,
    description   text      not null,
    status        text      not null,
    technician_id bigint references app_user,
    starts_at     timestamp,
    ends_at       timestamp,
    work_done     text,
    created_at    timestamp not null,
    started_at    timestamp,
    completed_at  timestamp,
    check (status in ('NEW', 'CANCELLED')
        or (technician_id is not null and starts_at is not null and ends_at > starts_at)),
    -- jeden technik nie może mieć dwóch wizyt w tym samym czasie
    constraint technician_no_overlap exclude using gist
        (technician_id with =, tsrange(starts_at, ends_at) with &&) where (status <> 'CANCELLED')
);
create index on work_order (client_id);
create index on work_order (device_id);
create index on work_order (starts_at);

create table incoming_email (
    id          bigint generated always as identity primary key,
    message_id  text      not null unique,
    sender      text      not null,
    subject     text      not null,
    body        text      not null,
    received_at timestamp not null,
    status      text      not null,
    error       text,
    order_id    bigint references work_order
);

create table notification (
    id         bigint generated always as identity primary key,
    recipient  text      not null,
    subject    text      not null,
    body       text      not null,
    created_at timestamp not null,
    claimed_at timestamp,
    sent_at    timestamp
);
create index on notification (id) where sent_at is null;

create table quote (
    id         bigint generated always as identity primary key,
    order_id   bigint    not null references work_order,
    status     text      not null,
    token      uuid      not null unique,
    created_at timestamp not null,
    decided_at timestamp
);
create index on quote (order_id);

create table quote_item (
    quote_id   bigint         not null references quote on delete cascade,
    position   integer        not null,
    name       text           not null,
    quantity   numeric(10, 2) not null check (quantity > 0),
    unit_price numeric(12, 2) not null check (unit_price >= 0),
    vat_rate   integer        not null check (vat_rate between 0 and 23),
    primary key (quote_id, position)
);
