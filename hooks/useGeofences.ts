import { useState, useCallback } from "react";
import { Alert } from "react-native";
import { LatLng } from "react-native-maps";
import { enviarNotificacao } from "../utils/notificationUtils";
import { pontoEstaNoPoligono } from "../utils/geofenceUtils";
import { GeofenceArea } from "../types";

export const useGeofences = () => {
  const [geofences, setGeofences] = useState<GeofenceArea[]>([]);
  const [geofenceAlerts, setGeofenceAlerts] = useState<Record<string, boolean>>({});

  const verificarGeofences = useCallback(
    (animalId: string, localizacao: { lat: number; lon: number }) => {
      geofences.forEach((geofence) => {
        const pontoAtual = {
          latitude: localizacao.lat,
          longitude: localizacao.lon,
        };
        const estaNoPoligono = pontoEstaNoPoligono(pontoAtual, geofence.coordinates);
        const chaveAlerta = `${animalId}_${geofence.id}`;

        if (!geofence.alertsEnabled || !geofence.animalIds.includes(animalId)) {
          return;
        }

        if (!estaNoPoligono && !geofenceAlerts[chaveAlerta]) {
          setGeofenceAlerts((prev) => ({ ...prev, [chaveAlerta]: true }));

          enviarNotificacao(
            `🚨 Alerta de Cerca Virtual`,
            `Animal ${animalId} saiu da área "${geofence.name}"`
          );

          Alert.alert(
            "🚨 Alerta de Cerca Virtual",
            `Animal ${animalId} saiu da área "${geofence.name}"`,
            [
              { text: "OK", style: "default" },
              {
                text: "Ir para o Animal",
                onPress: () => {
                  // Implementar lógica para centralizar no animal
                },
              },
            ]
          );
        }

        if (estaNoPoligono && geofenceAlerts[chaveAlerta]) {
          setGeofenceAlerts((prev) => ({ ...prev, [chaveAlerta]: false }));

          enviarNotificacao(
            `✅ Animal de Volta`,
            `Animal ${animalId} retornou para a área "${geofence.name}"`
          );
        }
      });
    },
    [geofences, geofenceAlerts]
  );

  const adicionarGeofence = useCallback((novaGeofence: GeofenceArea) => {
    setGeofences((prev) => [...prev, novaGeofence]);
  }, []);

  const removerGeofence = useCallback((geofenceId: string) => {
    setGeofences((prev) => prev.filter((g) => g.id !== geofenceId));
  }, []);

  return {
    geofences,
    verificarGeofences,
    adicionarGeofence,
    removerGeofence,
  };
};