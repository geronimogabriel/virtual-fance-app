import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { AnimalData } from "../types";

interface AnimalInfoProps {
  animal: AnimalData | null;
}

const AnimalInfo: React.FC<AnimalInfoProps> = ({ animal }) => {
  if (!animal) {
    return null; // Não exibe nada se não houver animal selecionado
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🐂 Animal {animal.currentLocation.id}</Text>
      <View style={styles.infoGrid}>
        <View style={styles.infoItem}>
          <Text style={styles.infoLabel}>📍 Latitude:</Text>
          <Text style={styles.infoValue}>
            {animal.currentLocation.lat.toFixed(6)}
          </Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.infoLabel}>📍 Longitude:</Text>
          <Text style={styles.infoValue}>
            {animal.currentLocation.lon.toFixed(6)}
          </Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.infoLabel}>🚶 Velocidade:</Text>
          <Text style={styles.infoValue}>
            {animal.currentLocation.spd} km/h
          </Text>
        </View>
        <View style={styles.infoItem}>
          <Text style={styles.infoLabel}>🔋 Bateria:</Text>
          <Text style={styles.infoValue}>{animal.currentLocation.bat}%</Text>
        </View>
      </View>
      <Text style={styles.lastUpdate}>
        Última atualização: {new Date(animal.lastUpdate).toLocaleTimeString()}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 15,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#ddd",
  },
  title: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 10,
    color: "#333",
  },
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  infoItem: {
    width: "48%",
    marginBottom: 8,
  },
  infoLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#333",
  },
  lastUpdate: {
    fontSize: 12,
    color: "#888",
    textAlign: "center",
    marginTop: 10,
  },
});

export default AnimalInfo;
