import { Image } from "expo-image";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { colours, radius, space } from "@/lib/theme";

export function Poster({ uri, title, width }: { uri: string | null; title: string; width?: number }) {
  return (
    <View style={[styles.poster, width ? { width } : null]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityLabel={title} />
      ) : (
        <Text style={styles.posterFallback} numberOfLines={3}>{title}</Text>
      )}
    </View>
  );
}

export function Button({ label, onPress, variant = "primary", disabled, loading }: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  loading?: boolean;
}) {
  const primary = variant === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.button, primary ? styles.buttonPrimary : styles.buttonSecondary, (pressed || disabled) && { opacity: 0.7 }]}
    >
      {loading ? <ActivityIndicator color={primary ? colours.accentForeground : colours.foreground} /> : (
        <Text style={[styles.buttonText, { color: primary ? colours.accentForeground : colours.foreground }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: space(1.5) }}>
      <Text style={styles.label}>{props.label}</Text>
      <TextInput placeholderTextColor={colours.muted} {...props} style={[styles.input, props.style]} />
    </View>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {children ? <Text style={styles.muted}>{children}</Text> : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.background },
  h1: { color: colours.foreground, fontSize: 26, fontWeight: "600", letterSpacing: -0.3 },
  text: { color: colours.foreground, fontSize: 15, lineHeight: 22 },
  muted: { color: colours.muted, fontSize: 13, textAlign: "center" },
  label: { color: colours.foreground, fontSize: 14, fontWeight: "500" },
  input: {
    height: 44, borderRadius: radius.control, borderWidth: 1, borderColor: colours.border,
    backgroundColor: colours.surface, color: colours.foreground, paddingHorizontal: space(3), fontSize: 15,
  },
  button: { height: 44, borderRadius: radius.control, alignItems: "center", justifyContent: "center", paddingHorizontal: space(4) },
  buttonPrimary: { backgroundColor: colours.accent },
  buttonSecondary: { backgroundColor: colours.surfaceRaised, borderWidth: 1, borderColor: colours.border },
  buttonText: { fontSize: 15, fontWeight: "600" },
  poster: {
    aspectRatio: 2 / 3, borderRadius: radius.control, overflow: "hidden", backgroundColor: colours.surfaceRaised,
    borderWidth: 1, borderColor: colours.border, justifyContent: "center", alignItems: "center",
  },
  posterFallback: { color: colours.muted, fontSize: 11, textAlign: "center", padding: space(2) },
  empty: {
    margin: space(4), padding: space(8), borderRadius: radius.card, borderWidth: 1, borderStyle: "dashed",
    borderColor: colours.border, alignItems: "center", gap: space(2),
  },
  emptyTitle: { color: colours.foreground, fontSize: 16, fontWeight: "600", textAlign: "center" },
});
