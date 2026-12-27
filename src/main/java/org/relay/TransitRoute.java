package org.relay;

import java.util.ArrayList;
import java.util.List;

public record TransitRoute(String id, String mode, String name, String color, int vehicles,
                           List<TransitStop> stops, List<RouteSegment> segments) {
    public TransitRoute {
        if (stops.size() < 2 || segments.size() != stops.size() - 1
                || segments.stream().anyMatch(segment -> segment.points().size() < 2)) {
            throw new IllegalArgumentException("Each leg must have a route shape: " + id);
        }
    }

    List<Leg> itinerary() {
        var legs = new ArrayList<Leg>();
        var profile = ServiceProfile.forMode(mode);
        for (int i = 0; i < stops.size() - 1; i++) {
            legs.add(new Leg(stops.get(i + 1), stops.get(i).secondsToNext(), stops.getLast().name(),
                segments.get(i), false, i + 1 == stops.size() - 1, profile));
        }
        for (int i = stops.size() - 1; i > 0; i--) {
            legs.add(new Leg(stops.get(i - 1), stops.get(i - 1).secondsToNext(), stops.getFirst().name(),
                segments.get(i - 1), true, i == 1, profile));
        }
        return legs;
    }

    record Leg(TransitStop to, int travelSeconds, String destination, RouteSegment segment,
               boolean reverse, boolean terminal, ServiceProfile profile) {
        int durationSeconds() {
            return travelSeconds + profile.dwellSeconds(terminal);
        }

        RouteSegment.Point positionAt(double elapsed) {
            double fraction = profile.distanceFraction(travelSeconds, elapsed);
            return segment.position(reverse ? 1 - fraction : fraction);
        }
    }
}
