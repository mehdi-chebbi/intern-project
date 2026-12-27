UPDATE transit_route SET display_order = 4, vehicles = 5 WHERE id = 'T1';

INSERT INTO transit_route (id, mode, name, color, vehicles, display_order) VALUES
    ('B36', 'Bus', 'Le Bardo ↔ Tunis Marine', '#bc651b', 5, 3),
    ('T2', 'Train', 'Tunis Ville ↔ Radès', '#b03c73', 4, 5);

UPDATE transit_route SET vehicles = 7 WHERE id = 'B12';
UPDATE transit_route SET vehicles = 6 WHERE id = 'B24';

INSERT INTO transit_stop(id, name, location)
SELECT id, name, ST_SetSRID(ST_MakePoint(lon, lat), 4326)
FROM (VALUES
    ('bardo', 'Le Bardo', 10.135, 36.808),
    ('tunis-ville', 'Tunis Ville', 10.180, 36.793),
    ('jebel-jelloud', 'Jebel Jelloud', 10.205, 36.765),
    ('megrine', 'Mégrine', 10.235, 36.771),
    ('rades', 'Radès', 10.272, 36.769)
) AS stops(id, name, lon, lat);

INSERT INTO route_stop VALUES
    ('B36','bardo',1,95), ('B36','bab-saadoun',2,100),
    ('B36','centre',3,90), ('B36','tunis-marine',4,1),
    ('T2','tunis-ville',1,140), ('T2','jebel-jelloud',2,110),
    ('T2','megrine',3,120), ('T2','rades',4,1);
