package org.relay;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class TransitControllerTest {
    private MockMvc mvc;

    @BeforeEach void configure() {
        var repository = mock(TransitRepository.class);
        when(repository.routes()).thenReturn(List.of(TransitSimulationTest.ROUTE));
        var clock = Clock.fixed(Instant.ofEpochSecond(30), ZoneOffset.UTC);
        mvc = MockMvcBuilders.standaloneSetup(new TransitController(repository, clock)).build();
    }

    @Test void snapshotIsExplicitlySimulatedAndFresh() throws Exception {
        mvc.perform(get("/api/live")).andExpect(status().isOk())
            .andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.simulated").value(true))
            .andExpect(jsonPath("$.vehicles[0].etaSeconds").value(30));
    }

    @Test void stopArrivalsReturnTheExpectedVehicle() throws Exception {
        mvc.perform(get("/api/stops/marsa/arrivals")).andExpect(status().isOk())
            .andExpect(jsonPath("$[0].vehicleId").value("T1-1"))
            .andExpect(jsonPath("$[0].destination").value("La Marsa"));
    }

    @Test void unknownStopReturnsNotFound() throws Exception {
        mvc.perform(get("/api/stops/unknown/arrivals")).andExpect(status().isNotFound());
    }
}
