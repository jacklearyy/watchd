import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Button, Empty, styles } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { colours, space } from "@/lib/theme";

type Profile = { username: string; display_name: string | null; bio: string | null; created_at: string };

export default function ProfileScreen() {
  const { session } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    if (!session) return;
    supabase.from("profiles").select("username, display_name, bio, created_at").eq("id", session.user.id).maybeSingle()
      .then(({ data }) => setProfile(data as Profile | null));
  }, [session]);

  if (!session) {
    return (
      <View style={styles.screen}>
        <Empty title="Sign in to Watchd">Track movies, TV, anime, books and manga.</Empty>
        <View style={{ paddingHorizontal: space(4) }}><Button label="Sign in" onPress={() => router.push("/login")} /></View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ padding: space(4), gap: space(4) }}>
      <View style={{ gap: space(1) }}>
        <Text style={styles.h1}>{profile?.display_name || profile?.username || "…"}</Text>
        {profile && (
          <Text style={{ color: colours.muted }}>
            @{profile.username} · Joined {new Date(profile.created_at).toLocaleDateString("en-AU", { month: "long", year: "numeric" })}
          </Text>
        )}
      </View>
      {profile?.bio ? <Text style={styles.text}>{profile.bio}</Text> : null}
      <Text style={{ color: colours.muted, fontSize: 13 }}>Edit your profile, images and privacy on the Watchd website. Favourites and statistics arrive in later phases.</Text>
      <Button label="Sign out" variant="secondary" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}
