INSERT INTO transit_route VALUES
    ('B12', 'Bus', 'City Centre ↔ La Goulette', '#275bd8', 3, 1),
    ('B24', 'Bus', 'Bab Saadoun ↔ La Marsa', '#00856b', 2, 2),
    ('T1', 'Train', 'Tunis Marine ↔ La Marsa', '#854bd1', 2, 3);

INSERT INTO transit_stop(id, name, location)
SELECT id, name, ST_SetSRID(ST_MakePoint(lon,lat),4326)
FROM (VALUES
  ('centre','City Centre',10.174,36.800),
  ('passage','Passage',10.181,36.807),
  ('tunis-marine','Tunis Marine',10.190,36.801),
  ('lac-one','Les Berges du Lac',10.232,36.837),
  ('lac-two','Lac 2',10.274,36.846),
  ('goulette','La Goulette',10.302,36.819),
  ('bab-saadoun','Bab Saadoun',10.151,36.810),
  ('mutuelleville','Mutuelleville',10.177,36.835),
  ('ain-zaghouan','Aïn Zaghouan',10.278,36.866),
  ('marsa','La Marsa',10.328,36.882),
  ('goulette-neuve','Goulette Neuve',10.307,36.830),
  ('kram','Le Kram',10.318,36.841),
  ('carthage','Carthage',10.326,36.858),
  ('sidi-bou-said','Sidi Bou Saïd',10.339,36.872)
) AS stops(id,name,lon,lat);

INSERT INTO route_stop VALUES
  ('B12','centre',1,65), ('B12','passage',2,75), ('B12','lac-one',3,125),
  ('B12','lac-two',4,100), ('B12','goulette',5,1),
  ('B24','bab-saadoun',1,85), ('B24','mutuelleville',2,105), ('B24','lac-one',3,95),
  ('B24','ain-zaghouan',4,110), ('B24','marsa',5,1),
  ('T1','tunis-marine',1,135), ('T1','goulette',2,45), ('T1','goulette-neuve',3,55),
  ('T1','kram',4,55), ('T1','carthage',5,60), ('T1','sidi-bou-said',6,50), ('T1','marsa',7,1);
