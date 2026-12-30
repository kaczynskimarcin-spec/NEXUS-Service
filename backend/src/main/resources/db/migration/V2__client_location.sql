alter table client
    add latitude double precision,
    add longitude double precision,
    -- adres, dla którego sprawdzono już współrzędne (także bez wyniku)
    add geocoded_address text;
