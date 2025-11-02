import React, { useEffect, useState, useRef, useCallback } from "react";
import AnimatedAnimalMarker from "../../components/AnimatedAnimalMarker"; // +++
import {
  Dimensions,
  StyleSheet,
  Text,
  View,
  ScrollView,
  Alert,
  TouchableOpacity,
  Modal, // +++
  TextInput, // +++
  Platform,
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

const SOCKET_URL = "http://192.168.0.125:3000"; // troque pelo IP da sua API Node.js
const GEOFENCE_ALERT_COOLDOWN_MS = 60_000; // + evita spam de alertas (60s)
const LATLON_EPSILON = 1e-6;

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
  id: string;
  name: string;
  coordinates: LatLng[];
  animalIds: string[]; // animais que devem ser monitorados nesta área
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
  const [geofenceAlerts, setGeofenceAlerts] = useState<Record<string, boolean>>(
    {}
  );
  const [geofenceAlertCooldown, setGeofenceAlertCooldown] = useState<
    Record<string, number>
  >({}); // +++
  // Modal de nome da geofence (cross-platform)
  const [isNameModalVisible, setIsNameModalVisible] = useState(false); // +++
  const [geofenceName, setGeofenceName] = useState("");

  const mapRef = useRef<MapView | null>(null);
  const socketRef = useRef<Socket | null>(null);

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
  }, []);

  // Função para verificar se um ponto está dentro de um polígono (algoritmo Ray Casting)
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
  const enviarNotificacao = useCallback(
    async (titulo: string, corpo: string) => {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: titulo,
          body: corpo,
          sound: "default",
        },
        trigger: null,
      });
    },
    []
  );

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
        const estaNoPoligono = pontoEstaNoPoligono(
          pontoAtual,
          geofence.coordinates
        );
        const chaveAlerta = `${animalId}_${geofence.id}`;

        const agora = Date.now();
        const ultimoEnvio = geofenceAlertCooldown[chaveAlerta] ?? 0;
        const emCooldown = agora - ultimoEnvio < GEOFENCE_ALERT_COOLDOWN_MS;

        // Se o animal saiu da área e não tínhamos alertado ainda
        if (!estaNoPoligono && !geofenceAlerts[chaveAlerta] && !emCooldown) {
          setGeofenceAlerts((prev) => ({ ...prev, [chaveAlerta]: true }));
          setGeofenceAlertCooldown((prev) => ({
            ...prev,
            [chaveAlerta]: agora,
          }));
          // Enviar notificação
          enviarNotificacao(
            `🚨 Alerta de Cerca Virtual`,
            `Animal ${animalId} saiu da área "${geofence.name}"`
          );

          // Mostrar alerta no app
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

        // Se o animal voltou para a área, resetar o alerta
        if (estaNoPoligono && geofenceAlerts[chaveAlerta] && !emCooldown) {
          setGeofenceAlerts((prev) => ({ ...prev, [chaveAlerta]: false }));
          setGeofenceAlertCooldown((prev) => ({
            ...prev,
            [chaveAlerta]: agora,
          }));

          enviarNotificacao(
            `✅ Animal de Volta`,
            `Animal ${animalId} retornou para a área "${geofence.name}"`
          );
        }
      });
    },
    [
      geofences,
      geofenceAlerts,
      geofenceAlertCooldown,
      pontoEstaNoPoligono,
      enviarNotificacao,
    ]
  );

  // Memoiza a função de atualização de telemetria para evitar re-renders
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

        // Adiciona nova posição ao caminho apenas se for diferente da anterior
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

        // Limita o caminho aos últimos 50 pontos para performance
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

      // Verificar violações de geofence
      verificarGeofences(data.id, dataWithTimestamp);

      // Auto-seleciona o primeiro animal se nenhum estiver selecionado
      setSelectedAnimal((prev) => prev || data.id);
    },
    [verificarGeofences]
  );

  // Conecta ao WebSocket apenas uma vez
  useEffect(() => {
    if (socketRef.current) return; // Evita múltiplas conexões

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

    // Cleanup na desmontagem do componente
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

  // Função para centralizar mapa no animal selecionado (otimizada)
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

  // Calcula região inicial apenas uma vez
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

    // Se não houver animal selecionado, mostra todos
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

  // Define região inicial apenas uma vez
  useEffect(() => {
    if (!initialRegionSet && Object.keys(animals).length > 0) {
      setInitialRegionSet(true);
    }
  }, [animals, initialRegionSet]);

  // Função para lidar com toque no mapa para criar geofence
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
          return prev; // ignora ponto colado
        }
        return [...prev, newPoint];
      });
    },
    [isCreatingGeofence]
  );

  // Função para iniciar criação de geofence
  const iniciarGeofence = useCallback(() => {
    setIsCreatingGeofence(true);
    setTempGeofencePoints([]);
    Alert.alert(
      "Criar Cerca Virtual",
      "Toque no mapa para marcar os pontos da área. Mínimo 3 pontos.",
      [{ text: "OK" }]
    );
  }, []);

  // Função para finalizar criação de geofence
  const finalizarGeofence = useCallback(() => {
    if (tempGeofencePoints.length < 3) {
      Alert.alert(
        "Erro",
        "Você precisa de pelo menos 3 pontos para criar uma área."
      );
      return;
    }

    // Alert.prompt(
    //   "Nome da Área",
    //   "Digite um nome para esta cerca virtual:",
    //   (nome) => {
    //     if (!nome) return;

    //     const novaGeofence: GeofenceArea = {
    //       id: Date.now().toString(),
    //       name: nome,
    //       coordinates: tempGeofencePoints,
    //       animalIds: Object.keys(animals), // Por padrão, monitora todos os animais
    //       alertsEnabled: true,
    //     };

    //     setGeofences((prev) => [...prev, novaGeofence]);
    //     setIsCreatingGeofence(false);
    //     setTempGeofencePoints([]);

    //     Alert.alert("Sucesso", `Cerca virtual "${nome}" criada com sucesso!`);
    //   }
    // );
    // Abre modal para nomear (cross-platform)
    setGeofenceName("");
    setIsNameModalVisible(true);
  }, [tempGeofencePoints, animals]);

  const confirmCreateGeofence = useCallback(() => {
    const nome =
      geofenceName?.trim() || `Área ${new Date().toLocaleTimeString()}`;

    const novaGeofence: GeofenceArea = {
      id: Date.now().toString(),
      name: nome,
      coordinates: tempGeofencePoints,
      animalIds: Object.keys(animals), // por padrão monitora todos os animais
      alertsEnabled: true,
    };

    setGeofences((prev) => [...prev, novaGeofence]);
    setIsCreatingGeofence(false);
    setTempGeofencePoints([]);
    setIsNameModalVisible(false);
    setGeofenceName("");

    Alert.alert("Sucesso", `Cerca virtual "${nome}" criada com sucesso!`);
  }, [geofenceName, tempGeofencePoints, animals]);
  // Função para cancelar criação de geofence
  const cancelarGeofence = useCallback(() => {
    setIsCreatingGeofence(false);
    setTempGeofencePoints([]);
  }, []);

  const desfazerUltimoPonto = useCallback(() => {
    // +++
    setTempGeofencePoints((prev) => prev.slice(0, -1));
  }, []);

  // Função para remover geofence
  const removerGeofence = useCallback((geofenceId: string) => {
    Alert.alert(
      "Remover Cerca Virtual",
      "Tem certeza que deseja remover esta cerca virtual?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Remover",
          style: "destructive",
          onPress: () => {
            setGeofences((prev) => prev.filter((g) => g.id !== geofenceId));
          },
        },
      ]
    );
  }, []);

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
        (g) =>
          g.animalIds.includes(id) && !pontoEstaNoPoligono(ponto, g.coordinates)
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
                {/* Pontos temporários */}
                {tempGeofencePoints.map((point, index) => (
                  <Marker
                    key={index}
                    coordinate={point}
                    pinColor="#FFA500"
                    title={`Ponto ${index + 1}`}
                  />
                ))}

                {/* Polígono temporário se tiver pelo menos 3 pontos */}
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

            {/* Marcadores para todos os animais */}
            {animalIds.map((animalId) => {
              const animal = animals[animalId];
              const isSelected = animalId === selectedAnimal;

              // Verificar se animal está fora de alguma geofence
              // const estaForaDaArea = geofences.some((geofence) => {
              //   if (!geofence.animalIds.includes(animalId)) return false;
              //   const pontoAnimal = {
              //     latitude: animal.currentLocation.lat,
              //     longitude: animal.currentLocation.lon,
              //   };
              //   return !pontoEstaNoPoligono(pontoAnimal, geofence.coordinates);
              // });

              const estaForaDaArea = animalsForaDaArea.has(animalId);

              return (
                <React.Fragment key={animalId}>
                  {/* Caminho do animal */}
                  {animal.path.length > 1 && (
                    <Polyline
                      coordinates={animal.path}
                      strokeColor={
                        isSelected
                          ? "rgba(255, 0, 0, 0.8)"
                          : "rgba(136, 136, 136, 0.5)"
                      }
                      strokeWidth={isSelected ? 3 : 2}
                    />
                  )}

                  {/* Marcador atual */}
                  {/* <Marker
                    coordinate={{
                      latitude: animal.currentLocation.lat,
                      longitude: animal.currentLocation.lon,
                    }}
                    title={`Animal ${animalId} ${estaForaDaArea ? "⚠️" : ""}`}
                    description={`Vel: ${
                      animal.currentLocation.spd
                    } km/h | Bat: ${animal.currentLocation.bat}%${
                      estaForaDaArea ? " | FORA DA ÁREA" : ""
                    }`}
                    pinColor={
                      estaForaDaArea
                        ? "#FF4444"
                        : isSelected
                        ? "#FF0000"
                        : "#FFA500"
                    }
                    onPress={() => setSelectedAnimal(animalId)}
                  /> */}

                  <AnimatedAnimalMarker
                    coordinate={{
                      latitude: animal.currentLocation.lat,
                      longitude: animal.currentLocation.lon,
                    }}
                    title={`Animal ${animalId} ${estaForaDaArea ? "⚠️" : ""}`}
                    description={`Vel: ${
                      animal.currentLocation.spd
                    } km/h | Bat: ${animal.currentLocation.bat}%${
                      estaForaDaArea ? " | FORA DA ÁREA" : ""
                    }`}
                    pinColor={
                      estaForaDaArea
                        ? "#FF4444"
                        : isSelected
                        ? "#FF0000"
                        : "#FFA500"
                    }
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
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={cancelarGeofence}
              >
                <Text style={styles.buttonText}>❌ Cancelar</Text>
              </TouchableOpacity>
              {tempGeofencePoints.length > 0 && ( // +++
                <TouchableOpacity
                  style={styles.createButton}
                  onPress={desfazerUltimoPonto}
                >
                  <Text style={styles.buttonText}>↩️ Desfazer ponto</Text>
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
              <TouchableOpacity
                style={styles.createButton}
                onPress={iniciarGeofence}
              >
                <Text style={styles.buttonText}>📍 Nova Cerca Virtual</Text>
              </TouchableOpacity>
              <Text style={styles.geofenceCount}>
                {geofences.length} cerca(s) ativa(s)
              </Text>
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
                const animal = animals[animalId];
                // const estaForaDaArea = geofences.some((geofence) => {
                //   if (!geofence.animalIds.includes(animalId)) return false;
                //   const pontoAnimal = {
                //     latitude: animal.currentLocation.lat,
                //     longitude: animal.currentLocation.lon,
                //   };
                //   return !pontoEstaNoPoligono(
                //     pontoAnimal,
                //     geofence.coordinates
                //   );
                // });

                const estaForaDaArea = animalsForaDaArea.has(animalId);
                return (
                  <TouchableOpacity
                    key={animalId}
                    style={[
                      styles.animalButton,
                      selectedAnimal === animalId &&
                        styles.selectedAnimalButton,
                      estaForaDaArea && styles.alertAnimalButton,
                    ]}
                    onPress={() => {
                      console.log(`🎯 Selecionando animal: ${animalId}`);
                      setSelectedAnimal(animalId);
                      setTimeout(() => centerOnAnimal(animalId), 200);
                    }}
                  >
                    <Text
                      style={[
                        styles.animalButtonText,
                        selectedAnimal === animalId &&
                          styles.selectedAnimalButtonText,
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
                  <Text style={styles.infoValue}>
                    {currentAnimal.currentLocation.spd} km/h
                  </Text>
                </View>
                <View style={styles.infoItem}>
                  <Text style={styles.infoLabel}>🔋 Bateria:</Text>
                  <Text style={styles.infoValue}>
                    {currentAnimal.currentLocation.bat}%
                  </Text>
                </View>
              </View>
              <Text style={styles.lastUpdate}>
                Última atualização:{" "}
                {new Date(currentAnimal.lastUpdate).toLocaleTimeString()}
              </Text>
            </View>
          )}
        </>
      ) : (
        <View style={styles.waiting}>
          <Text style={styles.waitingText}>
            📡 Aguardando dados do ESP32...
          </Text>
          <Text style={styles.waitingSubtext}>
            {isConnected ? "Conectado ao servidor" : "Tentando conectar..."}
          </Text>
        </View>
      )}

      {/* Modal para nomear geofence (cross-platform) */}
      <Modal
        visible={isNameModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setIsNameModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Nome da Área</Text>
            <Text style={styles.modalSubtitle}>
              Digite um nome para esta cerca virtual:
            </Text>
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
            {Platform.OS === "android" && (
              <Text style={styles.modalHint}>
                Dica: Alert.prompt não existe no Android, por isso usamos este
                modal.
              </Text>
            )}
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
    height: Dimensions.get("window").height * 0.55,
  },

  // Controles de Geofence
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

  // Modal styles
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

  // Estilos da Lista (mantidos do código original)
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

  // Movement indicator styles
  movementIndicator: {
    position: "absolute",
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
  },
  movementPulse: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FF0000",
    opacity: 0.6,
  },
});
