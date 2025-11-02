import React, { useEffect, useState } from "react";
import {
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import io from "socket.io-client";

const SOCKET_URL = "http://192.168.0.125:3000"; // Use o mesmo IP do mapa

interface TelemetryData {
  id: string;
  lat: number;
  lon: number;
  spd: number;
  bat: number;
  timestamp: string;
}

export default function Lista() {
  const [dados, setDados] = useState<TelemetryData[]>([]);
  const [selectedAnimal, setSelectedAnimal] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socket.on("connect", () => {
      console.log("✅ Lista conectada ao WebSocket");
      setIsConnected(true);
    });

    socket.on("disconnect", () => {
      console.log("❌ Lista desconectada do WebSocket");
      setIsConnected(false);
    });

    socket.on("telemetry", (msg: Omit<TelemetryData, "timestamp">) => {
      const dataWithTimestamp: TelemetryData = {
        ...msg,
        timestamp: new Date().toISOString(),
      };

      setDados((prev) => {
        // Adiciona no topo e limita a 100 registros para performance
        const newData = [dataWithTimestamp, ...prev];
        return newData.slice(0, 100);
      });
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Filtra dados por animal selecionado
  const filteredData = selectedAnimal
    ? dados.filter((item) => item.id === selectedAnimal)
    : dados;

  // Lista de animais únicos
  const uniqueAnimals = Array.from(
    new Set(dados.map((item) => item.id))
  ).sort();

  const renderItem = ({
    item,
    index,
  }: {
    item: TelemetryData;
    index: number;
  }) => (
    <View style={[styles.item, index === 0 && styles.latestItem]}>
      <View style={styles.itemHeader}>
        <Text style={styles.itemTitle}>🐂 Animal {item.id}</Text>
        <Text style={styles.itemTime}>
          {new Date(item.timestamp).toLocaleTimeString()}
        </Text>
      </View>
      <View style={styles.itemGrid}>
        <View style={styles.itemField}>
          <Text style={styles.fieldLabel}>📍 Coordenadas:</Text>
          <Text style={styles.fieldValue}>
            {item.lat.toFixed(6)}, {item.lon.toFixed(6)}
          </Text>
        </View>
        <View style={styles.itemField}>
          <Text style={styles.fieldLabel}>🚶 Velocidade:</Text>
          <Text style={styles.fieldValue}>{item.spd} km/h</Text>
        </View>
        <View style={styles.itemField}>
          <Text style={styles.fieldLabel}>🔋 Bateria:</Text>
          <Text
            style={[
              styles.fieldValue,
              { color: item.bat < 20 ? "#F44336" : "#4CAF50" },
            ]}
          >
            {item.bat}%
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Header com status e filtros */}
      <View style={styles.header}>
        <View
          style={[
            styles.statusIndicator,
            { backgroundColor: isConnected ? "#4CAF50" : "#F44336" },
          ]}
        >
          <Text style={styles.statusText}>
            {isConnected ? "🟢 Online" : "🔴 Offline"}
          </Text>
        </View>
        <Text style={styles.dataCount}>
          {filteredData.length} registro{filteredData.length !== 1 ? "s" : ""}
        </Text>
      </View>

      {/* Filtro por animal */}
      {uniqueAnimals.length > 1 && (
        <View style={styles.filterContainer}>
          <TouchableOpacity
            style={[
              styles.filterButton,
              !selectedAnimal && styles.activeFilter,
            ]}
            onPress={() => setSelectedAnimal(null)}
          >
            <Text
              style={[
                styles.filterText,
                !selectedAnimal && styles.activeFilterText,
              ]}
            >
              Todos
            </Text>
          </TouchableOpacity>
          {uniqueAnimals.map((animalId) => (
            <TouchableOpacity
              key={animalId}
              style={[
                styles.filterButton,
                selectedAnimal === animalId && styles.activeFilter,
              ]}
              onPress={() => setSelectedAnimal(animalId)}
            >
              <Text
                style={[
                  styles.filterText,
                  selectedAnimal === animalId && styles.activeFilterText,
                ]}
              >
                Animal {animalId}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Lista de dados */}
      <FlatList
        data={filteredData}
        keyExtractor={(item, index) => `${item.id}-${item.timestamp}-${index}`}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              {isConnected ? "📡 Aguardando dados..." : "🔄 Reconectando..."}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },

  // Estilos do Mapa
  statusBar: {
    padding: 8,
    alignItems: "center",
  },
  statusText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 12,
  },
  map: {
    width: Dimensions.get("window").width,
    height: Dimensions.get("window").height * 0.6,
  },
  animalSelector: {
    maxHeight: 60,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#ddd",
  },
  animalButton: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginHorizontal: 5,
    backgroundColor: "#f0f0f0",
    borderRadius: 20,
    alignSelf: "center",
  },
  selectedAnimalButton: {
    backgroundColor: "#007AFF",
  },
  animalButtonText: {
    fontSize: 14,
    color: "#333",
  },
  selectedAnimalButtonText: {
    color: "white",
    fontWeight: "bold",
  },
  info: {
    padding: 15,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#ddd",
  },
  infoTitle: {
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
  waiting: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  waitingText: {
    fontSize: 18,
    color: "#666",
    textAlign: "center",
  },
  waitingSubtext: {
    fontSize: 14,
    color: "#999",
    marginTop: 10,
  },

  // Estilos da Lista
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#ddd",
  },
  statusIndicator: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
  },
  dataCount: {
    fontSize: 14,
    color: "#666",
  },
  filterContainer: {
    flexDirection: "row",
    padding: 10,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#ddd",
  },
  filterButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
    backgroundColor: "#f0f0f0",
    borderRadius: 15,
  },
  activeFilter: {
    backgroundColor: "#007AFF",
  },
  filterText: {
    fontSize: 12,
    color: "#666",
  },
  activeFilterText: {
    color: "white",
    fontWeight: "bold",
  },
  item: {
    padding: 15,
    marginHorizontal: 10,
    marginVertical: 5,
    backgroundColor: "#fff",
    borderRadius: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  latestItem: {
    borderLeftWidth: 4,
    borderLeftColor: "#4CAF50",
  },
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#333",
  },
  itemTime: {
    fontSize: 12,
    color: "#888",
  },
  itemGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  itemField: {
    width: "48%",
    marginBottom: 5,
  },
  fieldLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 2,
  },
  fieldValue: {
    fontSize: 14,
    fontWeight: "bold",
    color: "#333",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 50,
  },
  emptyText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
  },
});
