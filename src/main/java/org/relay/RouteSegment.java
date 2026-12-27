package org.relay;

import java.util.List;

public record RouteSegment(List<Point> points) {
    public record Point(double longitude, double latitude) {}

    static Point point(TransitStop stop) {
        return new Point(stop.longitude(), stop.latitude());
    }

    Point position(double fraction) {
        if (fraction <= 0) return points.getFirst();
        if (fraction >= 1) return points.getLast();
        double remaining = fraction * lengthDegrees();
        for (int i = 1; i < points.size(); i++) {
            Point a = points.get(i - 1);
            Point b = points.get(i);
            double part = distance(a, b);
            if (part > 0 && remaining <= part) {
                double ratio = remaining / part;
                return new Point(a.longitude() + (b.longitude() - a.longitude()) * ratio,
                    a.latitude() + (b.latitude() - a.latitude()) * ratio);
            }
            remaining -= part;
        }
        return points.getLast();
    }

    double lengthMeters() {
        return lengthDegrees() * 111_195;
    }

    private double lengthDegrees() {
        double length = 0;
        for (int i = 1; i < points.size(); i++) {
            length += distance(points.get(i - 1), points.get(i));
        }
        return length;
    }

    private static double distance(Point a, Point b) {
        double scale = Math.cos(Math.toRadians((a.latitude() + b.latitude()) / 2));
        return Math.hypot((b.longitude() - a.longitude()) * scale, b.latitude() - a.latitude());
    }
}
