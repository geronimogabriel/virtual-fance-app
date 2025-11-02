// This file exports TypeScript interfaces and types used throughout the application.

import { LatLng } from "react-native-maps";

export interface TelemetryData {
  id: string;
  lat: number;
  lon: number;
  spd: number;
  bat: number;
  timestamp?: string;
}

export interface AnimalData {
  currentLocation: TelemetryData;
  path: { latitude: number; longitude: number }[];
  lastUpdate: string;
}

export interface GeofenceArea {
  id: string;
  name: string;
  coordinates: LatLng[];
  animalIds: string[]; // animals to be monitored in this area
  alertsEnabled: boolean;
}