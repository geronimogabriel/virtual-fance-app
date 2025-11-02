import React from "react";
import { View, Text, StyleSheet } from "react-native";

interface MapStatusBarProps {
  isConnected: boolean;
  isCreatingGeofence: boolean;
  tempGeofencePointsCount: number;
}

const MapStatusBar: React.FC<MapStatusBarProps> = ({
  isConnected,
  isCreatingGeofence,
  tempGeofencePointsCount,
}) => {
  return (
    <View
      style={[
        styles.statusBar,
        { backgroundColor: isConnected ? "#4CAF50" : "#F44336" },
      ]}
    >
      <Text style={styles.statusText}>
        {isConnected ? "🟢 Conectado" : "🔴 Desconectado"}
      </Text>
      {isCreatingGeofence && (
        <Text style={styles.statusText}>
          📍 Criando cerca virtual ({tempGeofencePointsCount} pontos)
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  statusBar: {
    padding: 8,
    alignItems: "center",
  },
  statusText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 12,
  },
});

export default MapStatusBar;
