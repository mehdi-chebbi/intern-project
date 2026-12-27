package org.relay;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.List;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization
class TransitRepository {
    private final List<TransitRoute> routes;

    TransitRepository(JdbcTemplate jdbc, ObjectMapper json) {
        routes = jdbc.query("""
            SELECT id, mode, name, color, vehicles FROM transit_route ORDER BY display_order
            """, (row, index) -> {
                String id = row.getString("id");
                List<TransitStop> stops = jdbc.query("""
                    SELECT s.id, s.name, ST_X(s.location), ST_Y(s.location), rs.travel_seconds
                    FROM route_stop rs JOIN transit_stop s ON s.id = rs.stop_id
                    WHERE rs.route_id = ? ORDER BY rs.sequence
                    """, (stop, n) -> new TransitStop(stop.getString(1), stop.getString(2),
                        stop.getDouble(3), stop.getDouble(4), stop.getInt(5)), id);
                String mode = row.getString("mode");
                List<RouteSegment> shapes = segments(json, id, stops);
                var profile = ServiceProfile.forMode(mode);
                for (int i = 0; i < shapes.size(); i++) {
                    TransitStop stop = stops.get(i);
                    stops.set(i, new TransitStop(stop.id(), stop.name(), stop.longitude(), stop.latitude(),
                        profile.travelSeconds(shapes.get(i), stop.secondsToNext())));
                }
                return new TransitRoute(id, mode, row.getString("name"),
                    row.getString("color"), row.getInt("vehicles"), List.copyOf(stops), shapes);
            });
    }

    private static List<RouteSegment> segments(ObjectMapper json, String id, List<TransitStop> stops) {
        try (var input = new ClassPathResource("routes/" + id + ".json").getInputStream()) {
            List<RouteSegment> shapes = json.readValue(input, new TypeReference<>() {});
            if (shapes.size() != stops.size() - 1) {
                throw new IllegalArgumentException("Unexpected route shape count for " + id);
            }
            var result = new ArrayList<RouteSegment>();
            for (int i = 0; i < shapes.size(); i++) {
                var points = new ArrayList<RouteSegment.Point>();
                points.add(RouteSegment.point(stops.get(i)));
                points.addAll(shapes.get(i).points());
                points.add(RouteSegment.point(stops.get(i + 1)));
                result.add(new RouteSegment(List.copyOf(points)));
            }
            return List.copyOf(result);
        } catch (IOException error) {
            throw new UncheckedIOException("Cannot load route shapes for " + id, error);
        }
    }

    List<TransitRoute> routes() {
        return routes;
    }
}
