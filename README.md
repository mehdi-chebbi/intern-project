# Tunis Transit

Tunis Transit is a public, simulated bus and train tracker for Greater Tunis. It uses an OpenStreetMap basemap, approximate stop coordinates, three fictional bus lines and two fictional rail services, with 27 simulated vehicles. Routes and predictions are for demonstration. The browser needs internet access to load the real map from OpenStreetMap. The simulation itself runs in the local app.

## Run

Run `docker compose up --build -d`, then open http://localhost:8080. No login is required. The app is published on loopback. PostGIS stays on the Compose network. `docker compose down` stops the preview and preserves the database volume.

Search for La Marsa or Tunis Marine, or select a stop on the map. Select a colored vehicle marker to highlight its full line and open its trip panel with next stops and arrival times. The trip panel shows speed in km/h and reads zero while the vehicle is parked. Use Follow to center the map on that vehicle. Drag the map, select another item, or close the panel to stop following. Use the mode buttons or route legend to narrow the view. Drag to pan the map and use the wheel or map controls to zoom.

## Test and hand off

The source Dockerfile runs the Maven tests during its build. For a standalone build use Java 21 and `mvn -B verify`. Run `python scripts/smoke.py` against the Docker preview to check the public endpoints, actual vehicle movement and stop predictions.

The app is one JAR. To demonstrate the CD artifact handoff, download the validated JAR as `tunis-transit.jar`, verify its checksum, and use `docker build -f Dockerfile.artifact -t tunis-transit:local .`. This path directly consumes the downloaded artifact.

- `GET /api/network` serves the PostGIS-backed demo lines and stops.
- `GET /api/live` serves the current vehicle positions and simulated arrival predictions.
- `GET /api/stops/tunis-marine/arrivals` serves the next predictions for a stop.
- `GET /actuator/health` and `GET /actuator/prometheus` support the local operations exercises.

The simulation uses route distance, gradual acceleration and braking, and different stop and terminal waits for buses and trains. These times model the demo and are separate from real services. Short-term position samples let the browser animate markers between feed updates. Tests use a fixed clock so boundary cases are reproducible.

## Security exercises

The tracked root .env contains disposable Docker preview values. For a classroom scanner gate demonstration, `security-exercises/` contains synthetic Gitleaks and Semgrep markers, excluded from the package and image. Run `gitleaks dir security-exercises --config security-exercises/gitleaks.toml --redact` or `semgrep scan --config security-exercises/semgrep.yml --error security-exercises` to exercise the intended failure path.

The demo bus lines use road geometry derived from OpenStreetMap via routing.openstreetmap.de. The rail paths use approximate waypoints. Stop assignments, vehicle movement, and arrivals are simulated.
