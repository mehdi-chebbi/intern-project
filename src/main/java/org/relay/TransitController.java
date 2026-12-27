package org.relay;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@Controller
class TransitController {
    private final TransitRepository repository;
    private final Clock clock;

    TransitController(TransitRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @GetMapping("/") String map() { return "transit"; }

    @GetMapping("/api/network")
    @ResponseBody Map<String, Object> network() {
        return Map.of("simulated", true, "routes", repository.routes());
    }

    @GetMapping("/api/live")
    @ResponseBody ResponseEntity<Snapshot> vehicles() {
        Instant now = clock.instant();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(new Snapshot(true, now, TransitSimulation.snapshot(repository.routes(), now)));
    }

    @GetMapping("/api/stops/{id}/arrivals")
    @ResponseBody ResponseEntity<List<TransitSimulation.Arrival>> arrivals(@PathVariable String id) {
        boolean exists = repository.routes().stream().flatMap(route -> route.stops().stream())
            .anyMatch(stop -> stop.id().equals(id));
        if (!exists) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Stop not found");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .body(TransitSimulation.arrivalsAt(TransitSimulation.snapshot(repository.routes(), clock.instant()), id));
    }

    record Snapshot(boolean simulated, Instant updatedAt, List<TransitSimulation.Vehicle> vehicles) {}
}
