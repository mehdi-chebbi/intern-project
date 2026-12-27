"""Smoke-test the running Tunis Transit deployment."""
import argparse
import json
import time
from urllib.error import HTTPError
from urllib.request import urlopen


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:8080")
    base = parser.parse_args().url

    def get(path):
        with urlopen(base + path, timeout=10) as response:
            return response.read().decode()

    assert json.loads(get("/actuator/health"))["status"] == "UP"
    page = get("/")
    assert "Simulated data" not in page and 'id="close-details"' in page
    routes = json.loads(get("/api/network"))["routes"]
    assert [route["id"] for route in routes] == ["B12", "B24", "B36", "T1", "T2"]
    assert all(stop["secondsToNext"] >= 20 for route in routes for stop in route["stops"][:-1])
    before = json.loads(get("/api/live"))
    assert before["simulated"]
    for vehicle in before["vehicles"]:
        assert vehicle["state"] in {"En route", "At stop", "Terminal layover"}
        assert (vehicle["departureSeconds"] > 0) == vehicle["stopped"]
        assert 0 <= vehicle["speedKph"] <= (34 if vehicle["mode"] == "Bus" else 54)
        if vehicle["stopped"]:
            assert vehicle["speedKph"] == 0
    assert len(before["vehicles"]) == 27
    assert {route["id"]: route["vehicles"] for route in routes} == {"B12": 7, "B24": 6, "B36": 5, "T1": 5, "T2": 4}
    assert all(vehicle["motion"][0]["offsetMs"] == 250 for vehicle in before["vehicles"])
    time.sleep(2)
    after = json.loads(get("/api/live"))
    assert before["updatedAt"] != after["updatedAt"]
    assert any((a["longitude"], a["latitude"]) != (b["longitude"], b["latitude"])
               for a, b in zip(before["vehicles"], after["vehicles"]))
    arrivals = json.loads(get("/api/stops/tunis-marine/arrivals"))
    assert arrivals and all(arrival["route"] in {"T1", "B36"} for arrival in arrivals)
    assert [arrival["seconds"] for arrival in arrivals] == sorted(arrival["seconds"] for arrival in arrivals)
    try:
        get("/api/stops/nonexistent/arrivals")
    except HTTPError as error:
        assert error.code == 404
    else:
        raise AssertionError("Unknown stop should return 404")
    print("Passed: deployment health, public map, PostGIS network, movement, and stop arrivals.")


if __name__ == "__main__":
    main()
