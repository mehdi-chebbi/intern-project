UPDATE transit_route SET vehicles = CASE id
    WHEN 'B12' THEN 6
    WHEN 'B24' THEN 5
    WHEN 'T1' THEN 4
    ELSE vehicles
END
WHERE id IN ('B12', 'B24', 'T1');
