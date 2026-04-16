/**
 * locationService.ts — Typed location utilities using expo-location.
 *
 * Provides permission management, current-position fetching,
 * reverse geocoding, and Google Maps URL generation.
 */
import * as Location from 'expo-location';

export interface Coords {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  altitude: number | null;
  timestamp: number;
}

export interface GeoAddress {
  city: string | null;
  district: string | null;
  region: string | null;
  country: string | null;
  formattedAddress: string;
}

// ─── Permissions ────────────────────────────────────────────────

export async function requestPermission(): Promise<boolean> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function hasPermission(): Promise<boolean> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

// ─── Position ───────────────────────────────────────────────────

export async function getCurrentLocation(): Promise<Coords> {
  const granted = await requestPermission();
  if (!granted) throw new Error('Location permission not granted');

  const loc = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });

  return {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    accuracy: loc.coords.accuracy,
    altitude: loc.coords.altitude,
    timestamp: loc.timestamp,
  };
}

/**
 * Faster but less accurate position — good for a quick initial
 * reading while the precise fix is still being computed.
 */
export async function getQuickLocation(): Promise<Coords> {
  const granted = await requestPermission();
  if (!granted) throw new Error('Location permission not granted');

  const loc = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });

  return {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    accuracy: loc.coords.accuracy,
    altitude: loc.coords.altitude,
    timestamp: loc.timestamp,
  };
}

// ─── Reverse geocoding ─────────────────────────────────────────

export async function reverseGeocode(
  latitude: number,
  longitude: number,
): Promise<GeoAddress> {
  try {
    const [result] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (!result) {
      return { city: null, district: null, region: null, country: null, formattedAddress: formatCoords(latitude, longitude) };
    }
    const parts = [result.name, result.district, result.city, result.region].filter(Boolean);
    return {
      city: result.city,
      district: result.district,
      region: result.region,
      country: result.country,
      formattedAddress: parts.join(', ') || formatCoords(latitude, longitude),
    };
  } catch {
    return { city: null, district: null, region: null, country: null, formattedAddress: formatCoords(latitude, longitude) };
  }
}

// ─── Formatting helpers ─────────────────────────────────────────

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(6)}° N, ${lng.toFixed(6)}° E`;
}

export function getGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function getGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
