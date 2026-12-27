package org.relay;

enum ServiceProfile {
    BUS(34, 8, 25, 90),
    TRAIN(54, 14, 35, 120);

    private final int cruiseKph;
    private final int rampSeconds;
    private final int stopSeconds;
    private final int terminalSeconds;

    ServiceProfile(int cruiseKph, int rampSeconds, int stopSeconds, int terminalSeconds) {
        this.cruiseKph = cruiseKph;
        this.rampSeconds = rampSeconds;
        this.stopSeconds = stopSeconds;
        this.terminalSeconds = terminalSeconds;
    }

    static ServiceProfile forMode(String mode) {
        return "Train".equals(mode) ? TRAIN : BUS;
    }

    int travelSeconds(RouteSegment segment, int minimumSeconds) {
        double cruiseMetersPerSecond = cruiseKph / 3.6;
        return Math.max(minimumSeconds, (int) Math.ceil(segment.lengthMeters() / cruiseMetersPerSecond + rampSeconds));
    }

    int dwellSeconds(boolean terminal) {
        return terminal ? terminalSeconds : stopSeconds;
    }

    int speedKph(RouteSegment segment, int travelSeconds, double elapsed) {
        if (elapsed <= 0 || elapsed >= travelSeconds) return 0;
        double ramp = Math.min(rampSeconds, travelSeconds / 2d);
        double factor = Math.min(1, Math.min(elapsed, travelSeconds - elapsed) / ramp);
        return (int) Math.round(3.6 * segment.lengthMeters() * factor / (travelSeconds - ramp));
    }

    double distanceFraction(int travelSeconds, double elapsed) {
        if (elapsed >= travelSeconds) return 1;
        double ramp = Math.min(rampSeconds, travelSeconds / 2d);
        double effective = travelSeconds - ramp;
        if (elapsed < ramp) return elapsed * elapsed / (2 * ramp * effective);
        double remaining = travelSeconds - elapsed;
        if (remaining < ramp) return 1 - remaining * remaining / (2 * ramp * effective);
        return (elapsed - ramp / 2) / effective;
    }
}
