import { MEDIA_TYPE_META, statusLabel, type LibraryStatus, type MediaType } from "@watchd/core";
import { Link, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { Button, Empty, Poster, styles } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { colours, space } from "@/lib/theme";
import { router } from "expo-router";

type Row = {
  id: string;
  status: LibraryStatus;
  media: { type: MediaType; title: string; poster_url: string | null; release_year: number | null; media_external_ids: { source: string; external_id: string }[] };
};

export default function LibraryScreen() {
  const { session } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("library_entries")
      .select("id, status, media:media_items!inner(type, title, poster_url, release_year, media_external_ids(source, external_id))")
      .order("updated_at", { ascending: false })
      .limit(200);
    setError(error?.message ?? null);
    setRows((data ?? []) as unknown as Row[]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (session) load();
    }, [session, load]),
  );

  if (!session) {
    return (
      <View style={styles.screen}>
        <Empty title="Sign in to see your library">Your library syncs with the Watchd website.</Empty>
        <View style={{ paddingHorizontal: space(4) }}><Button label="Sign in" onPress={() => router.push("/login")} /></View>
      </View>
    );
  }
  if (!rows) return <View style={styles.screen}><ActivityIndicator color={colours.accent} style={{ marginTop: space(10) }} /></View>;

  return (
    <View style={styles.screen}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colours.accent} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListEmptyComponent={error ? <Empty title="Couldn't load your library">{error}</Empty> : <Empty title="Your library is empty">Search on Discover and add something.</Empty>}
        contentContainerStyle={{ padding: space(4), gap: space(3) }}
        renderItem={({ item }) => {
          const ext = item.media.media_external_ids[0];
          return (
            <Link href={{ pathname: "/media/[source]/[id]", params: { source: ext?.source ?? "", id: ext?.external_id ?? "" } }} asChild>
              <Pressable style={{ flexDirection: "row", gap: space(3), alignItems: "center" }}>
                <Poster uri={item.media.poster_url} title={item.media.title} width={52} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: colours.foreground, fontSize: 15, fontWeight: "500" }} numberOfLines={1}>{item.media.title}</Text>
                  <Text style={{ color: colours.muted, fontSize: 12 }}>
                    {MEDIA_TYPE_META[item.media.type].label} · {item.media.release_year ?? "Year unknown"}
                  </Text>
                  <Text style={{ color: colours.accent, fontSize: 12 }}>{statusLabel(item.status, item.media.type)}</Text>
                </View>
              </Pressable>
            </Link>
          );
        }}
      />
    </View>
  );
}
