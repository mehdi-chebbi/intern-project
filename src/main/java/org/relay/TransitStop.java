package org.relay;

public record TransitStop(String id, String name, double longitude, double latitude, int secondsToNext) {}
