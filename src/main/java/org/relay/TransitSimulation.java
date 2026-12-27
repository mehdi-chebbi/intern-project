package org.relay;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

final class TransitSimulation {
    private static final int SAMPLE_MS = 250;
    private static final int HORIZON_MS = 2750;

    private TransitSimulation() {}

    static List<Vehicle> snapshot(List<TransitRoute> routes, Instant now) {
        var vehicles = new ArrayList<Vehicle>();
        double seconds = now.getEpochSecond() + now.getNano() / 1_000_000_000d;
        for (TransitRoute route : routes) {
            List<TransitRoute.Leg> legs = route.itinerary();
            int cycle = legs.stream().mapToInt(TransitRoute.Leg::durationSeconds).sum();
            for (int i = 0; i < route.vehicles(); i++) {
                double time = ((seconds + i * cycle / route.vehicles()) % cycle + cycle) % cycle;
                vehicles.add(locate(route, legs, i + 1, time));
            }
        }
        return List.copyOf(vehicles);
    }

    private static Vehicle locate(TransitRoute route, List<TransitRoute.Leg> legs, int number, double elapsed) {
        var phase = phaseAt(legs, 0, elapsed);
        var leg = legs.get(phase.index());
        var predictions = arrivals(legs, phase.index(), phase.elapsed());
        var position = phase.position(legs);
        var motion = new ArrayList<MotionPoint>();
        for (int offset = SAMPLE_MS; offset <= HORIZON_MS; offset += SAMPLE_MS) {
            var point = phaseAt(legs, phase.index(), phase.elapsed() + offset / 1000d).position(legs);
            motion.add(new MotionPoint(offset, point.longitude(), point.latitude()));
        }
        boolean stopped = phase.elapsed() >= leg.travelSeconds();
        String state = !stopped ? "En route" : leg.terminal() ? "Terminal layover" : "At stop";
        int departureSeconds = stopped ? (int) Math.ceil(leg.durationSeconds() - phase.elapsed()) : 0;
        int speedKph = leg.profile().speedKph(leg.segment(), leg.travelSeconds(), phase.elapsed());
        return new Vehicle(route.id() + "-" + number, route.id(), route.mode(), leg.destination(),
            position.longitude(), position.latitude(), leg.to().id(), leg.to().name(),
            predictions.getFirst().seconds(), stopped, state, departureSeconds, speedKph, predictions, List.copyOf(motion));
    }

    private static Phase phaseAt(List<TransitRoute.Leg> legs, int index, double elapsed) {
        while (elapsed >= legs.get(index).durationSeconds()) {
            elapsed -= legs.get(index).durationSeconds();
            index = (index + 1) % legs.size();
        }
        return new Phase(index, elapsed);
    }

    private record Phase(int index, double elapsed) {
        RouteSegment.Point position(List<TransitRoute.Leg> legs) {
            return legs.get(index).positionAt(elapsed);
        }
    }

    private static List<Prediction> arrivals(List<TransitRoute.Leg> legs, int start, double elapsed) {
        var predictions = new ArrayList<Prediction>();
        var current = legs.get(start);
        predictions.add(new Prediction(current.to().id(), current.destination(),
            (int) Math.max(0, Math.ceil(current.travelSeconds() - elapsed))));
        double seconds = current.durationSeconds() - elapsed;
        for (int i = 1; i < legs.size(); i++) {
            var leg = legs.get((start + i) % legs.size());
            predictions.add(new Prediction(leg.to().id(), leg.destination(), (int) Math.ceil(seconds + leg.travelSeconds())));
            seconds += leg.durationSeconds();
        }
        return List.copyOf(predictions);
    }

    static List<Arrival> arrivalsAt(List<Vehicle> vehicles, String stop) {
        return vehicles.stream().flatMap(vehicle -> vehicle.predictions().stream()
            .filter(prediction -> prediction.stopId().equals(stop))
            .map(prediction -> new Arrival(vehicle.id(), vehicle.route(), prediction.destination(), prediction.seconds())))
            .sorted(Comparator.comparingInt(Arrival::seconds).thenComparing(Arrival::vehicleId))
            .limit(8).toList();
    }

    record Prediction(String stopId, String destination, int seconds) {}
    record Arrival(String vehicleId, String route, String destination, int seconds) {}
    record MotionPoint(int offsetMs, double longitude, double latitude) {}
    record Vehicle(String id, String route, String mode, String destination, double longitude, double latitude,
                   String nextStopId, String nextStop, int etaSeconds, boolean stopped, String state, int departureSeconds, int speedKph,
                   List<Prediction> predictions, List<MotionPoint> motion) {}
}
