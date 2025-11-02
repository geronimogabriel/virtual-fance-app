import React from "react";
import { View, Text, StyleSheet } from "react-native";

const WaitingForData = () => {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>📡 Aguardando dados do servidor...</Text>
      <Text style={styles.subtext}>
        Por favor, aguarde enquanto tentamos conectar.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#f5f5f5",
  },
  text: {
    fontSize: 18,
    color: "#666",
    textAlign: "center",
  },
  subtext: {
    fontSize: 14,
    color: "#999",
    marginTop: 10,
    textAlign: "center",
  },
});

export default WaitingForData;
