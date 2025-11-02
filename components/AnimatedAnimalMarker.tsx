import React, { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { Marker, AnimatedRegion, LatLng } from "react-native-maps";

type Props = {
  coordinate: LatLng;
  title?: string;
  description?: string;
  pinColor?: string;
  onPress?: () => void;
  animationDurationMs?: number;
};

export default function AnimatedAnimalMarker({
  coordinate,
  title,
  description,
  pinColor,
  onPress,
  animationDurationMs = 800,
}: Props) {
  const markerRef = useRef<Marker | null>(null);

  const animatedCoord = useRef(
    new AnimatedRegion({
      latitude: coordinate.latitude,
      longitude: coordinate.longitude,
      latitudeDelta: 0,
      longitudeDelta: 0,
    })
  ).current;

  useEffect(() => {
    const toCoord = {
      latitude: coordinate.latitude,
      longitude: coordinate.longitude,
    };

    // Android tem API nativa no Marker; iOS/ambos podem usar AnimatedRegion
    if (
      Platform.OS === "android" &&
      markerRef.current?.animateMarkerToCoordinate
    ) {
      markerRef.current.animateMarkerToCoordinate(toCoord, animationDurationMs);
      animatedCoord.setValue(toCoord); // mantém AnimatedRegion sincronizado
    } else {
      animatedCoord
        .timing({
          ...toCoord,
          duration: animationDurationMs,
          useNativeDriver: false,
        })
        .start();
    }
  }, [
    coordinate.latitude,
    coordinate.longitude,
    animatedCoord,
    animationDurationMs,
  ]);

  return (
    <Marker.Animated
      ref={markerRef}
      coordinate={animatedCoord}
      title={title}
      description={description}
      pinColor={pinColor}
      onPress={onPress}
      tracksViewChanges={false}
    />
  );
}
