import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  Dimensions,
  StyleSheet,
  View,
  ScrollView,
  Alert,
  TouchableOpacity,
} from "react-native";
import MapView, { Marker, Polyline, Polygon, LatLng } from "react-native-maps";
import { useAnimals } from "../../hooks/useAnimals";
import { useGeofences } from "../../hooks/useGeofences";
import { useSocket } from "../../hooks/useSocket";
import MapStatusBar from "../../components/MapStatusBar";
import AnimalInfo from "../../components/AnimalInfo";
import AnimalSelector from "../../components/AnimalSelector";
import GeofenceControls from "../../components/GeofanceControls";
import WaitingForData from "../../components/WaitingForData";

export default function Mapa() {
  const {
    animals,
    selectedAnimal,
    setSelectedAnimal,
    isConnected,
    initialRegionSet,
    centerOnAnimal,
  } = useAnimals();

  const {
    geofences,
    isCreatingGeofence,
    tempGeofencePoints,
    iniciarGeofence,
    finalizarGeofence,
    cancelarGeofence,
    removerGeofence,
  } = useGeofences();

  const { waitingForData } = useSocket();
  const handleMapPress = useCallback(
    (event: any) => {
      if (!isCreatingGeofence) return;

      const newPoint = event.nativeEvent.coordinate;
      setTempGeofencePoints((prev) => [...prev, newPoint]);
    },
    [isCreatingGeofence]
  );
  return (
    <View style={styles.container}>
      <MapStatusBar
        isConnected={isConnected}
        isCreatingGeofence={isCreatingGeofence}
        tempGeofencePoints={tempGeofencePoints}
      />
      {waitingForData ? (
        <WaitingForData />
      ) : (
        <>
          <MapView
            style={styles.map}
            initialRegion={initialRegionSet}
            showsUserLocation
            showsMyLocationButton
            onPress={handleMapPress}
          >
            {geofences.map((geofence) => (
              <Polygon
                key={geofence.id}
                coordinates={geofence.coordinates}
                strokeColor="#FF0000"
                strokeWidth={2}
                fillColor="rgba(255, 0, 0, 0.1)"
              />
            ))}
            {Object.keys(animals).map((animalId) => {
              const animal = animals[animalId];
              return (
                <React.Fragment key={animalId}>
                  <Polyline
                    coordinates={animal.path}
                    strokeColor="rgba(136, 136, 136, 0.5)"
                    strokeWidth={2}
                  />
                  <Marker
                    coordinate={{
                      latitude: animal.currentLocation.lat,
                      longitude: animal.currentLocation.lon,
                    }}
                    title={`Animal ${animalId}`}
                    description={`Vel: ${animal.currentLocation.spd} km/h | Bat: ${animal.currentLocation.bat}%`}
                  />
                </React.Fragment>
              );
            })}
          </MapView>
          <GeofenceControls
            isCreatingGeofence={isCreatingGeofence}
            iniciarGeofence={iniciarGeofence}
            finalizarGeofence={finalizarGeofence}
            cancelarGeofence={cancelarGeofence}
            removerGeofence={removerGeofence}
          />
          <AnimalSelector
            animals={animals}
            selectedAnimal={selectedAnimal}
            setSelectedAnimal={setSelectedAnimal}
            centerOnAnimal={centerOnAnimal}
          />
          {selectedAnimal && <AnimalInfo animal={animals[selectedAnimal]} />}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  map: {
    width: Dimensions.get("window").width,
    height: Dimensions.get("window").height * 0.55,
  },
});
