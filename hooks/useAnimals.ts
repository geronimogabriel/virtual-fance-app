import { useEffect, useState, useCallback } from "react";
import { TelemetryData, AnimalData } from "../types";

export const useAnimals = () => {
  const [animals, setAnimals] = useState<Record<string, AnimalData>>({});
  const [selectedAnimal, setSelectedAnimal] = useState<string | null>(null);

  const updateTelemetry = useCallback((data: TelemetryData) => {
    const timestamp = new Date().toISOString();
    const dataWithTimestamp = { ...data, timestamp };

    setAnimals((prev) => {
      const currentAnimal = prev[data.id] || {
        currentLocation: dataWithTimestamp,
        path: [],
        lastUpdate: timestamp,
      };

      const lastPosition = currentAnimal.path[currentAnimal.path.length - 1];
      const newPosition = { latitude: data.lat, longitude: data.lon };

      let newPath = currentAnimal.path;
      if (
        !lastPosition ||
        Math.abs(lastPosition.latitude - newPosition.latitude) > 0.000001 ||
        Math.abs(lastPosition.longitude - newPosition.longitude) > 0.000001
      ) {
        newPath = [...currentAnimal.path, newPosition];
      }

      const limitedPath = newPath.slice(-50);

      return {
        ...prev,
        [data.id]: {
          currentLocation: dataWithTimestamp,
          path: limitedPath,
          lastUpdate: timestamp,
        },
      };
    });

    setSelectedAnimal((prev) => prev || data.id);
  }, []);

  return {
    animals,
    selectedAnimal,
    setSelectedAnimal,
    updateTelemetry,
  };
};