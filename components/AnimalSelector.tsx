import React from "react";
import { ScrollView, TouchableOpacity, Text, StyleSheet } from "react-native";
import { AnimalData } from "../types"; // Importing the AnimalData type

interface AnimalSelectorProps {
  animals: Record<string, AnimalData>;
  selectedAnimal: string | null;
  onSelectAnimal: (animalId: string) => void;
}

const AnimalSelector: React.FC<AnimalSelectorProps> = ({
  animals,
  selectedAnimal,
  onSelectAnimal,
}) => {
  const animalIds = Object.keys(animals);

  return (
    <ScrollView
      horizontal
      style={styles.animalSelector}
      showsHorizontalScrollIndicator={false}
    >
      {animalIds.map((animalId) => {
        const animal = animals[animalId];
        const isSelected = animalId === selectedAnimal;

        return (
          <TouchableOpacity
            key={animalId}
            style={[
              styles.animalButton,
              isSelected && styles.selectedAnimalButton,
            ]}
            onPress={() => onSelectAnimal(animalId)}
          >
            <Text
              style={[
                styles.animalButtonText,
                isSelected && styles.selectedAnimalButtonText,
              ]}
            >
              Animal {animalId}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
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
});

export default AnimalSelector;
