CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE transit_route (
    id varchar(8) PRIMARY KEY,
    mode varchar(10) NOT NULL CHECK (mode IN ('Bus', 'Train')),
    name varchar(100) NOT NULL,
    color varchar(7) NOT NULL CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
    vehicles integer NOT NULL CHECK (vehicles BETWEEN 1 AND 12),
    display_order integer NOT NULL UNIQUE
);

CREATE TABLE transit_stop (
    id varchar(40) PRIMARY KEY,
    name varchar(100) NOT NULL,
    location geometry(Point, 4326) NOT NULL
);

CREATE TABLE route_stop (
    route_id varchar(8) NOT NULL REFERENCES transit_route(id),
    stop_id varchar(40) NOT NULL REFERENCES transit_stop(id),
    sequence integer NOT NULL CHECK (sequence > 0),
    travel_seconds integer NOT NULL CHECK (travel_seconds > 0),
    PRIMARY KEY (route_id, sequence),
    UNIQUE (route_id, stop_id)
);
