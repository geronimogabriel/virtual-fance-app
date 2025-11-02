import React from "react";
import { View, TouchableOpacity, Text, StyleSheet, Alert } from "react-native";

interface GeofenceControlsProps {
  isCreatingGeofence: boolean;
  tempGeofencePoints: { latitude: number; longitude: number }[];
  iniciarGeofence: () => void;
  finalizarGeofence: () => void;
  cancelarGeofence: () => void;
  geofenceCount: number;
}

const GeofenceControls: React.FC<GeofenceControlsProps> = ({
  isCreatingGeofence,
  tempGeofencePoints,
  iniciarGeofence,
  finalizarGeofence,
  cancelarGeofence,
  geofenceCount,
}) => {
  const handleFinalizeGeofence = () => {
    if (tempGeofencePoints.length < 3) {
      Alert.alert(
        "Erro",
        "Você precisa de pelo menos 3 pontos para criar uma área."
      );
      return;
    }
    finalizarGeofence();
  };

  return (
    <View style={styles.geofenceControls}>
      {isCreatingGeofence ? (
        <>
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={cancelarGeofence}
          >
            <Text style={styles.buttonText}>❌ Cancelar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.finishButton,
              tempGeofencePoints.length < 3 && styles.disabledButton,
            ]}
            onPress={handleFinalizeGeofence}
            disabled={tempGeofencePoints.length < 3}
          >
            <Text style={styles.buttonText}>✅ Finalizar</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <TouchableOpacity
            style={styles.createButton}
            onPress={iniciarGeofence}
          >
            <Text style={styles.buttonText}>📍 Nova Cerca Virtual</Text>
          </TouchableOpacity>
          <Text style={styles.geofenceCount}>
            {geofenceCount} cerca(s) ativa(s)
          </Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  geofenceControls: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#ddd",
  },
  createButton: {
    backgroundColor: "#4CAF50",
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  cancelButton: {
    backgroundColor: "#f44336",
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  finishButton: {
    backgroundColor: "#2196F3",
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  disabledButton: {
    backgroundColor: "#ccc",
  },
  buttonText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 14,
  },
  geofenceCount: {
    fontSize: 12,
    color: "#666",
  },
});

export default GeofenceControls;
