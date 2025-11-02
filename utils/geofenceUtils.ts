import { LatLng } from "react-native-maps";
import { GeofenceArea } from "../types";

export const pontoEstaNoPoligono = (ponto: LatLng, poligono: LatLng[]): boolean => {
  const x = ponto.latitude;
  const y = ponto.longitude;
  let inside = false;

  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const xi = poligono[i].latitude;
    const yi = poligono[i].longitude;
    const xj = poligono[j].latitude;
    const yj = poligono[j].longitude;

    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }

  return inside;
};

export const criarGeofence = (nome: string, pontos: LatLng[], animalIds: string[]): GeofenceArea => {
  return {
    id: Date.now().toString(),
    name: nome,
    coordinates: pontos,
    animalIds: animalIds,
    alertsEnabled: true,
  };
};