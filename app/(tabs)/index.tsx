import React, { useEffect, useState, useRef, useCallback } from "react";
import AnimatedAnimalMarker from "../../components/AnimatedAnimalMarker";
import {
  Dimensions,
  StyleSheet,
  Text,
  View,
  ScrollView,
  Alert,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
} from "react-native";
import MapView, {
  Marker,
  Polyline,
  Polygon,
  LatLng,
  MapPressEvent,
} from "react-native-maps";
import { io, Socket } from "socket.io-client";
import * as Notifications from "expo-notifications";

const SOCKET_URL = "http://172.20.10.2:3000"; // troque pelo IP da sua API Node.js
const API_URL = "http://172.20.10.2:3000"; // mesmo endereço da API
const GEOFENCE_ALERT_COOLDOWN_MS = 30_000; // 30 segundos de cooldown entre alertas para evitar spam
const LATLON_EPSILON = 1e-6; // Tolerância para evitar pontos duplicados

interface TelemetryData {
  id: string;
  lat: number;
  lon: number;
  spd: number;
  bat: number;
  timestamp?: string;
}

interface AnimalData {
  currentLocation: TelemetryData;
  path: { latitude: number; longitude: number }[];
  lastUpdate: string;
}

interface GeofenceArea {
  _id?: string; // ID do MongoDB
  id: string;
  name: string;
  coordinates: LatLng[];
  animalIds: string[];
  alertsEnabled: boolean;
}

// Configurar notificações
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export default function Mapa() {
  const [animals, setAnimals] = useState<Record<string, AnimalData>>({});
  const [selectedAnimal, setSelectedAnimal] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [initialRegionSet, setInitialRegionSet] = useState(false);

  // Estados para geofencing
  const [geofences, setGeofences] = useState<GeofenceArea[]>([]);
  const [isCreatingGeofence, setIsCreatingGeofence] = useState(false);
  const [tempGeofencePoints, setTempGeofencePoints] = useState<LatLng[]>([]);
  const [geofenceAlerts, setGeofenceAlerts] = useState<Record<string, boolean>>({});
  const [geofenceAlertCooldown, setGeofenceAlertCooldown] = useState<Record<string, number>>({});
  const [isNameModalVisible, setIsNameModalVisible] = useState(false);
  const [geofenceName, setGeofenceName] = useState("");
  const [isLoadingGeofences, setIsLoadingGeofences] = useState(false);

  const mapRef = useRef<MapView | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // ============= FUNÇÕES DE API =============

  // Carregar geofences do backend
  const carregarGeofences = useCallback(async () => {
    try {
      setIsLoadingGeofences(true);
      const response = await fetch(`${API_URL}/geofences`);
      const data = await response.json();

      if (data.success) {
        // Converter _id do MongoDB para id local
        const geofencesComId = data.geofences.map((g: any) => ({
          ...g,
          id: g._id,
        }));
        setGeofences(geofencesComId);
        console.log(`✅ ${data.total} cercas virtuais carregadas`);
      }
    } catch (error) {
      console.error("❌ Erro ao carregar geofences:", error);
      Alert.alert("Erro", "Não foi possível carregar as cercas virtuais");
    } finally {
      setIsLoadingGeofences(false);
    }
  }, []);

  // Criar geofence no backend
  const criarGeofenceBackend = async (geofence: Omit<GeofenceArea, "id" | "_id">) => {
    try {
      const response = await fetch(`${API_URL}/geofences`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(geofence),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Erro ao criar cerca virtual");
      }

      console.log("✅ Cerca virtual criada no backend:", data.geofence);
      return data.geofence;
    } catch (error) {
      console.error("❌ Erro ao criar geofence:", error);
      throw error;
    }
  };

  // Remover geofence do backend
  const removerGeofenceBackend = async (geofenceId: string) => {
    try {
      const response = await fetch(`${API_URL}/geofences/${geofenceId}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Erro ao remover cerca virtual");
      }

      console.log("✅ Cerca virtual removida do backend");
      return true;
    } catch (error) {
      console.error("❌ Erro ao remover geofence:", error);
      throw error;
    }
  };

  // ============= EFEITOS =============

  async function registerPushToken() {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== "granted") {
      console.warn("🚫 Permissão negada para notificações");
      return null;
    }

    const token = (
      await Notifications.getExpoPushTokenAsync({
        projectId: "b925d754-1363-4ed4-a6d0-dabc490e5719",
      })
    ).data;

    console.log("📨 Expo Push Token:", token);
    return token;
  }

  // Carregar geofences ao montar o componente
  useEffect(() => {
    carregarGeofences();
  }, [carregarGeofences]);

  // Configurar permissões de notificação
  useEffect(() => {
    const configurarNotificacoes = async () => {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permissão necessária",
          "Permita as notificações para receber alertas de cerca virtual."
        );
      }
    };
    configurarNotificacoes();
    registerPushToken();
  }, []);

  // Função para verificar se um ponto está dentro de um polígono
  const pontoEstaNoPoligono = useCallback(
    (ponto: LatLng, poligono: LatLng[]): boolean => {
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
    },
    []
  );

  // Função para enviar notificação
  const enviarNotificacao = useCallback(async (titulo: string, corpo: string) => {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: titulo,
        body: corpo,
        sound: "default",
      },
      trigger: null,
    });
  }, []);

  // Função para verificar violações de geofence
  const verificarGeofences = useCallback(
    (animalId: string, localizacao: TelemetryData) => {
      geofences.forEach((geofence) => {
        if (!geofence.alertsEnabled || !geofence.animalIds.includes(animalId)) {
          return;
        }

        const pontoAtual = {
          latitude: localizacao.lat,
          longitude: localizacao.lon,
        };
        const estaNoPoligono = pontoEstaNoPoligono(pontoAtual, geofence.coordinates);
        const chaveAlerta = `${animalId}_${geofence.id}`;

        const agora = Date.now();
        const ultimoEnvio = geofenceAlertCooldown[chaveAlerta] ?? 0;
        const emCooldown = agora - ultimoEnvio < GEOFENCE_ALERT_COOLDOWN_MS;

        if (!estaNoPoligono && !geofenceAlerts[chaveAlerta] && !emCooldown) {
          setGeofenceAlerts((prev) => ({ ...prev, [chaveAlerta]: true }));
          setGeofenceAlertCooldown((prev) => ({ ...prev, [chaveAlerta]: agora }));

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
                  setSelectedAnimal(animalId);
                  setTimeout(() => centerOnAnimal(animalId), 200);
                },
              },
            ]
          );
        }

        if (estaNoPoligono && geofenceAlerts[chaveAlerta] && !emCooldown) {
          setGeofenceAlerts((prev) => ({ ...prev, [chaveAlerta]: false }));
          setGeofenceAlertCooldown((prev) => ({ ...prev, [chaveAlerta]: agora }));

          enviarNotificacao(
            `✅ Animal de Volta`,
            `Animal ${animalId} retornou para a área "${geofence.name}"`
          );
        }
      });
    },
    [geofences, geofenceAlerts, geofenceAlertCooldown, pontoEstaNoPoligono, enviarNotificacao]
  );

  const updateTelemetry = useCallback(
    (data: TelemetryData) => {
      console.log("📡 Nova telemetria:", data);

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

      verificarGeofences(data.id, dataWithTimestamp);
      setSelectedAnimal((prev) => prev || data.id);
    },
    [verificarGeofences]
  );

  // Conecta ao WebSocket
  useEffect(() => {
    if (socketRef.current) return;

    console.log("🔌 Iniciando conexão WebSocket...");

    const socket = io(SOCKET_URL, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("✅ Conectado ao WebSocket");
      setIsConnected(true);
    });

    socket.on("disconnect", () => {
      console.log("❌ Desconectado do WebSocket");
      setIsConnected(false);
    });

    socket.on("telemetry", updateTelemetry);

    socket.on("connect_error", (error) => {
      console.error("❌ Erro de conexão:", error);
      setIsConnected(false);
    });

    return () => {
      console.log("🔌 Desconectando WebSocket...");
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!socketRef.current) return;
    const s = socketRef.current;
    s.off("telemetry");
    s.on("telemetry", updateTelemetry);
    return () => {
      s.off("telemetry", updateTelemetry);
    };
  }, [updateTelemetry]);

  const centerOnAnimal = useCallback(
    (animalId: string) => {
      const animal = animals[animalId];
      if (animal && mapRef.current) {
        mapRef.current.animateToRegion(
          {
            latitude: animal.currentLocation.lat,
            longitude: animal.currentLocation.lon,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
          },
          1000
        );
      }
    },
    [animals]
  );

  const getInitialRegion = useCallback(() => {
    const animalIds = Object.keys(animals);
    if (animalIds.length === 0) return null;

    if (selectedAnimal && animals[selectedAnimal]) {
      const animal = animals[selectedAnimal];
      return {
        latitude: animal.currentLocation.lat,
        longitude: animal.currentLocation.lon,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      };
    }

    let minLat = Infinity,
      maxLat = -Infinity;
    let minLon = Infinity,
      maxLon = -Infinity;

    animalIds.forEach((id) => {
      const animal = animals[id];
      minLat = Math.min(minLat, animal.currentLocation.lat);
      maxLat = Math.max(maxLat, animal.currentLocation.lat);
      minLon = Math.min(minLon, animal.currentLocation.lon);
      maxLon = Math.max(maxLon, animal.currentLocation.lon);
    });

    const padding = 0.01;
    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLon + maxLon) / 2,
      latitudeDelta: Math.max(maxLat - minLat + padding, 0.01),
      longitudeDelta: Math.max(maxLon - minLon + padding, 0.01),
    };
  }, [animals, selectedAnimal]);

  useEffect(() => {
    if (!initialRegionSet && Object.keys(animals).length > 0) {
      setInitialRegionSet(true);
    }
  }, [animals, initialRegionSet]);

  // ============= FUNÇÕES DE GEOFENCE =============

  const handleMapPress = useCallback(
    (event: MapPressEvent) => {
      if (!isCreatingGeofence) return;

      const newPoint = event.nativeEvent.coordinate;
      setTempGeofencePoints((prev) => {
        const last = prev[prev.length - 1];
        if (
          last &&
          Math.abs(last.latitude - newPoint.latitude) < LATLON_EPSILON &&
          Math.abs(last.longitude - newPoint.longitude) < LATLON_EPSILON
        ) {
          return prev;
        }
        return [...prev, newPoint];
      });
    },
    [isCreatingGeofence]
  );

  const iniciarGeofence = useCallback(() => {
    setIsCreatingGeofence(true);
    setTempGeofencePoints([]);
    Alert.alert(
      "Criar Cerca Virtual",
      "Toque no mapa para marcar os pontos da área. Mínimo 3 pontos.",
      [{ text: "OK" }]
    );
  }, []);

  const finalizarGeofence = useCallback(() => {
    if (tempGeofencePoints.length < 3) {
      Alert.alert("Erro", "Você precisa de pelo menos 3 pontos para criar uma área.");
      return;
    }

    setGeofenceName("");
    setIsNameModalVisible(true);
  }, [tempGeofencePoints]);

  const confirmCreateGeofence = useCallback(async () => {
    const nome = geofenceName?.trim() || `Área ${new Date().toLocaleTimeString()}`;

    try {
      // Criar no backend
      const novaGeofence = await criarGeofenceBackend({
        name: nome,
        coordinates: tempGeofencePoints,
        animalIds: Object.keys(animals),
        alertsEnabled: true,
      });

      // Adicionar localmente
      setGeofences((prev) => [
        ...prev,
        {
          ...novaGeofence,
          id: novaGeofence._id,
        },
      ]);

      setIsCreatingGeofence(false);
      setTempGeofencePoints([]);
      setIsNameModalVisible(false);
      setGeofenceName("");

      Alert.alert("Sucesso", `Cerca virtual "${nome}" criada com sucesso!`);
    } catch (error: any) {
      Alert.alert("Erro", error.message || "Não foi possível criar a cerca virtual");
    }
  }, [geofenceName, tempGeofencePoints, animals]);

  const cancelarGeofence = useCallback(() => {
    setIsCreatingGeofence(false);
    setTempGeofencePoints([]);
  }, []);

  const desfazerUltimoPonto = useCallback(() => {
    setTempGeofencePoints((prev) => prev.slice(0, -1));
  }, []);

  const removerGeofence = useCallback(async (geofenceId: string) => {
    Alert.alert(
      "Remover Cerca Virtual",
      "Tem certeza que deseja remover esta cerca virtual?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Remover",
          style: "destructive",
          onPress: async () => {
            try {
              // Remover do backend
              await removerGeofenceBackend(geofenceId);

              // Remover localmente
              setGeofences((prev) => prev.filter((g) => g.id !== geofenceId));

              Alert.alert("Sucesso", "Cerca virtual removida com sucesso!");
            } catch (error: any) {
              Alert.alert("Erro", error.message || "Não foi possível remover a cerca virtual");
            }
          },
        },
      ]
    );
  }, []);

  // ============= RENDER =============

  const animalIds = React.useMemo(() => Object.keys(animals), [animals]);
  const animalsForaDaArea = React.useMemo(() => {
    const out = new Set<string>();
    animalIds.forEach((id) => {
      const a = animals[id];
      if (!a) return;
      const ponto = {
        latitude: a.currentLocation.lat,
        longitude: a.currentLocation.lon,
      };
      const fora = geofences.some(
        (g) => g.animalIds.includes(id) && !pontoEstaNoPoligono(ponto, g.coordinates)
      );
      if (fora) out.add(id);
    });
    return out;
  }, [animalIds, animals, geofences, pontoEstaNoPoligono]);

  const currentAnimal = selectedAnimal ? animals[selectedAnimal] : null;
  const initialRegion = React.useMemo(
    () => (!initialRegionSet ? getInitialRegion() : null),
    [initialRegionSet, getInitialRegion]
  );

  return (
    <View style={styles.container}>
      {/* Status da Conexão */}
      <View
        style={[styles.statusBar, { backgroundColor: isConnected ? "#4CAF50" : "#F44336" }]}
      >
        <Text style={styles.statusText}>
          {isConnected ? "🟢 Conectado" : "🔴 Desconectado"}
        </Text>
        {isCreatingGeofence && (
          <Text style={styles.statusText}>
            📍 Criando cerca virtual ({tempGeofencePoints.length} pontos)
          </Text>
        )}
      </View>

      {animalIds.length > 0 ? (
        <>
          <MapView
            ref={mapRef}
            style={styles.map}
            initialRegion={initialRegion || undefined}
            showsUserLocation
            showsMyLocationButton
            onPress={handleMapPress}
            onMapReady={() => {
              console.log("🗺️ Mapa carregado");
            }}
          >
            {/* Geofences existentes */}
            {geofences.map((geofence) => (
              <Polygon
                key={geofence.id}
                coordinates={geofence.coordinates}
                strokeColor="#FF0000"
                strokeWidth={2}
                fillColor="rgba(255, 0, 0, 0.1)"
                tappable={true}
                onPress={() => {
                  Alert.alert(
                    geofence.name,
                    `Cerca virtual com ${geofence.coordinates.length} pontos\nMonitorando ${geofence.animalIds.length} animal(is)`,
                    [
                      { text: "Cancelar", style: "cancel" },
                      {
                        text: "Remover",
                        style: "destructive",
                        onPress: () => removerGeofence(geofence.id),
                      },
                    ]
                  );
                }}
              />
            ))}

            {/* Geofence temporária sendo criada */}
            {isCreatingGeofence && tempGeofencePoints.length > 0 && (
              <>
                {tempGeofencePoints.map((point, index) => (
                  <Marker
                    key={index}
                    coordinate={point}
                    pinColor="#FFA500"
                    title={`Ponto ${index + 1}`}
                  />
                ))}

                {tempGeofencePoints.length >= 3 && (
                  <Polygon
                    coordinates={tempGeofencePoints}
                    strokeColor="#FFA500"
                    strokeWidth={2}
                    fillColor="rgba(255, 165, 0, 0.2)"
                  />
                )}
              </>
            )}

            {/* Marcadores dos animais */}
            {animalIds.map((animalId) => {
              const animal = animals[animalId];
              const isSelected = animalId === selectedAnimal;
              const estaForaDaArea = animalsForaDaArea.has(animalId);

              return (
                <React.Fragment key={animalId}>
                  {animal.path.length > 1 && (
                    <Polyline
                      coordinates={animal.path}
                      strokeColor={
                        isSelected ? "rgba(255, 0, 0, 0.8)" : "rgba(136, 136, 136, 0.5)"
                      }
                      strokeWidth={isSelected ? 3 : 2}
                    />
                  )}

                  <AnimatedAnimalMarker
                    coordinate={{
                      latitude: animal.currentLocation.lat,
                      longitude: animal.currentLocation.lon,
                    }}
                    title={`Animal ${animalId} ${estaForaDaArea ? "⚠️" : ""}`}
                    description={`Vel: ${animal.currentLocation.spd} km/h | Bat: ${
                      animal.currentLocation.bat
                    }%${estaForaDaArea ? " | FORA DA ÁREA" : ""}`}
                    pinColor={estaForaDaArea ? "#FF4444" : isSelected ? "#FF0000" : "#FFA500"}
                    onPress={() => setSelectedAnimal(animalId)}
                    animationDurationMs={800}
                  />
                </React.Fragment>
              );
            })}
          </MapView>

          {/* Controles de Geofence */}
          {isCreatingGeofence ? (
            <View style={styles.geofenceControls}>
              <TouchableOpacity style={styles.cancelButton} onPress={cancelarGeofence}>
                <Text style={styles.buttonText}>❌ Cancelar</Text>
              </TouchableOpacity>
              {tempGeofencePoints.length > 0 && (
                <TouchableOpacity style={styles.createButton} onPress={desfazerUltimoPonto}>
                  <Text style={styles.buttonText}>↩️ Desfazer</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[
                  styles.finishButton,
                  tempGeofencePoints.length < 3 && styles.disabledButton,
                ]}
                onPress={finalizarGeofence}
                disabled={tempGeofencePoints.length < 3}
              >
                <Text style={styles.buttonText}>✅ Finalizar</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.geofenceControls}>
              <TouchableOpacity style={styles.createButton} onPress={iniciarGeofence}>
                <Text style={styles.buttonText}>📍 Nova Cerca Virtual</Text>
              </TouchableOpacity>
              {isLoadingGeofences ? (
                <ActivityIndicator size="small" color="#4CAF50" />
              ) : (
                <Text style={styles.geofenceCount}>{geofences.length} cerca(s) ativa(s)</Text>
              )}
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={carregarGeofences}
              >
                <Text style={styles.buttonText}>🔄</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Seletor de Animais */}
          {animalIds.length > 1 && (
            <ScrollView
              horizontal
              style={styles.animalSelector}
              showsHorizontalScrollIndicator={false}
            >
              {animalIds.map((animalId) => {
                const estaForaDaArea = animalsForaDaArea.has(animalId);
                return (
                  <TouchableOpacity
                    key={animalId}
                    style={[
                      styles.animalButton,
                      selectedAnimal === animalId && styles.selectedAnimalButton,
                      estaForaDaArea && styles.alertAnimalButton,
                    ]}
                    onPress={() => {
                      setSelectedAnimal(animalId);
                      setTimeout(() => centerOnAnimal(animalId), 200);
                    }}
                  >
                    <Text
                      style={[
                        styles.animalButtonText,
                        selectedAnimal === animalId && styles.selectedAnimalButtonText,
                      ]}
                    >
                      {estaForaDaArea ? "⚠️ " : ""}Animal {animalId}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {/* Informações do Animal Selecionado */}
          {currentAnimal && (
            <View style={styles.info}>
              <Text style={styles.infoTitle}>🐂 Animal {selectedAnimal}</Text>
              <View style={styles.infoGrid}>
                <View style={styles.infoItem}>
                  <Text style={styles.infoLabel}>📍 Latitude:</Text>
                  <Text style={styles.infoValue}>
                    {currentAnimal.currentLocation.lat.toFixed(6)}
                  </Text>
                </View>
                <View style={styles.infoItem}>
                  <Text style={styles.infoLabel}>📍 Longitude:</Text>
                  <Text style={styles.infoValue}>
                    {currentAnimal.currentLocation.lon.toFixed(6)}
                  </Text>
                </View>
                <View style={styles.infoItem}>
                  <Text style={styles.infoLabel}>🚶 Velocidade:</Text>
                  <Text style={styles.infoValue}>{currentAnimal.currentLocation.spd} km/h</Text>
                </View>
                <View style={styles.infoItem}>
                  <Text style={styles.infoLabel}>🔋 Bateria:</Text>
                  <Text style={styles.infoValue}>{currentAnimal.currentLocation.bat}%</Text>
                </View>
              </View>
              <Text style={styles.lastUpdate}>
                Última atualização: {new Date(currentAnimal.lastUpdate).toLocaleTimeString()}
              </Text>
            </View>
          )}
        </>
      ) : (
        <View style={styles.waiting}>
          <Text style={styles.waitingText}>📡 Aguardando dados do ESP32...</Text>
          <Text style={styles.waitingSubtext}>
            {isConnected ? "Conectado ao servidor" : "Tentando conectar..."}
          </Text>
        </View>
      )}

      {/* Modal para nomear geofence */}
      <Modal
        visible={isNameModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setIsNameModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Nome da Área</Text>
            <Text style={styles.modalSubtitle}>Digite um nome para esta cerca virtual:</Text>
            <TextInput
              value={geofenceName}
              onChangeText={setGeofenceName}
              placeholder="Ex.: Pasto Norte"
              style={styles.modalInput}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={confirmCreateGeofence}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.cancelButton, { flex: 1, marginRight: 8 }]}
                onPress={() => setIsNameModalVisible(false)}
              >
                <Text style={styles.buttonText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.finishButton, { flex: 1, marginLeft: 8 }]}
                onPress={confirmCreateGeofence}
              >
                <Text style={styles.buttonText}>Salvar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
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
    height: Dimensions.get("window").height * 0.55,
  },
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
  refreshButton: {
    backgroundColor: "#2196F3",
    paddingHorizontal: 12,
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
  alertAnimalButton: {
    backgroundColor: "#FF4444",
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 12,
    color: "#666",
    marginBottom: 12,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#333",
    marginBottom: 12,
  },
  modalActions: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
});