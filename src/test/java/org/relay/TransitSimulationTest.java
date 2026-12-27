package org.relay;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class TransitSimulationTest {
    static final TransitRoute ROUTE = new TransitRoute("T1", "Train", "Marine to Marsa", "#854bd1", 1,
        List.of(new TransitStop("marine", "Tunis Marine", 10.19, 36.8, 60),
            new TransitStop("marsa", "La Marsa", 10.33, 36.88, 1)), List.of(new RouteSegment(List.of(
                new RouteSegment.Point(10.19, 36.8), new RouteSegment.Point(10.33, 36.88)))));

    @Test void interpolatesPositionAndEta() {
        var vehicle = at(30);
        assertThat(vehicle.longitude()).isCloseTo(10.26, within(0.00001));
        assertThat(vehicle.latitude()).isCloseTo(36.84, within(0.00001));
        assertThat(vehicle.nextStopId()).isEqualTo("marsa");
        assertThat(vehicle.etaSeconds()).isEqualTo(30);
        assertThat(vehicle.stopped()).isFalse();
        assertThat(vehicle.speedKph()).isPositive();
    }

    @Test void dwellsAtTheStopThenReverses() {
        assertThat(at(65).stopped()).isTrue();
        assertThat(at(65).etaSeconds()).isZero();
        assertThat(at(65).speedKph()).isZero();
        assertThat(at(65).state()).isEqualTo("Terminal layover");
        assertThat(at(65).departureSeconds()).isEqualTo(115);
        assertThat(at(180).nextStopId()).isEqualTo("marine");
        assertThat(at(180).destination()).isEqualTo("Tunis Marine");
    }

    @Test void wrapsAtTheEndOfTheCycle() {
        assertThat(at(360)).isEqualTo(at(0));
    }

    @Test void predictsArrivalAtEitherStop() {
        List<TransitSimulation.Vehicle> vehicles = List.of(at(30));
        assertThat(TransitSimulation.arrivalsAt(vehicles, "marsa").getFirst().seconds()).isEqualTo(30);
        assertThat(TransitSimulation.arrivalsAt(vehicles, "marine").getFirst().seconds()).isEqualTo(210);
    }

    @Test void motionSamplesStayAtTheStopDuringDwellAndResumeOnDeparture() {
        var vehicle = at(179);
        assertThat(vehicle.motion().getFirst().offsetMs()).isEqualTo(250);
        assertThat(vehicle.motion().getFirst().longitude()).isEqualTo(10.33);
        assertThat(vehicle.motion().getLast().longitude()).isLessThan(10.33);
    }

    @Test void speedProfileAcceleratesAndBrakesAroundStops() {
        var profile = ServiceProfile.BUS;
        assertThat(profile.distanceFraction(60, 2)).isLessThan(2d / 60);
        assertThat(profile.distanceFraction(60, 30)).isEqualTo(.5);
        assertThat(1 - profile.distanceFraction(60, 58)).isLessThan(2d / 60);
        var segment = ROUTE.segments().getFirst();
        int travel = profile.travelSeconds(segment, 60);
        assertThat(profile.speedKph(segment, travel, travel / 2d)).isBetween(1, 34);
        assertThat(profile.speedKph(segment, travel, travel)).isZero();
        assertThat(profile.dwellSeconds(false)).isEqualTo(25);
        assertThat(profile.dwellSeconds(true)).isGreaterThan(profile.dwellSeconds(false));
    }

    private static TransitSimulation.Vehicle at(long seconds) {
        return TransitSimulation.snapshot(List.of(ROUTE), Instant.ofEpochSecond(seconds)).getFirst();
    }
}
