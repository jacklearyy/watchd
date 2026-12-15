import { Tabs } from "expo-router/tabs";
import { Compass, Library, User } from "lucide-react-native";
import { colours } from "@/lib/theme";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colours.background },
        headerTintColor: colours.foreground,
        tabBarStyle: { backgroundColor: colours.surface, borderTopColor: colours.border },
        tabBarActiveTintColor: colours.accent,
        tabBarInactiveTintColor: colours.muted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Discover", tabBarIcon: ({ color, size }) => <Compass color={color} size={size} /> }} />
      <Tabs.Screen name="library" options={{ title: "Library", tabBarIcon: ({ color, size }) => <Library color={color} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color, size }) => <User color={color} size={size} /> }} />
    </Tabs>
  );
}
