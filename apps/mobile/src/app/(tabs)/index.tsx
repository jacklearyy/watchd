import { MEDIA_TYPES, MEDIA_TYPE_META, type MediaType } from "@watchd/core";
import { Link } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Empty, Poster, styles } from "@/components/ui";
import { api, type MediaSummary } from "@/lib/api";
import { isConfigured } from "@/lib/config";
import { colours, space } from "@/lib/theme";

export default function DiscoverScreen() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState<MediaType>("movie");
  const [result, setResult] = useState<{ key: string; items: MediaSummary[]; error?: string } | null>(null);

  // Debounce typing.
  useEffect(() => {
    const t = setTimeout(() => setQuery(input.trim()), 350);
    return () => clearTimeout(t);
  }, [input]);

  const key = `${type}:${query}`;
  const searchable = query.length >= 2 && isConfigured;
  const loading = searchable && result?.key !== key;

  useEffect(() => {
    if (!searchable) return;
    const ctrl = new AbortController();
    api.search(query, type, ctrl.signal)
      .then((items) => setResult({ key, items }))
      .catch((e: Error) => e.name !== "AbortError" && setResult({ key, items: [], error: e.message }));
    return () => ctrl.abort();
  }, [key, query, type, searchable]);

  const current = result?.key === key ? result : null;

  return (
    <View style={styles.screen}>
      <View style={{ padding: space(4), gap: space(3) }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={`Search ${MEDIA_TYPE_META[type].plural.toLowerCase()}`}
          placeholderTextColor={colours.muted}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel="Search"
          style={styles.input}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2) }}>
          {MEDIA_TYPES.map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: t === type }}
              onPress={() => setType(t)}
              style={{ paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: 999, borderWidth: 1, borderColor: t === type ? colours.accent : colours.border, backgroundColor: t === type ? "rgba(245,165,36,0.15)" : "transparent" }}
            >
              <Text style={{ color: t === type ? colours.foreground : colours.muted, fontSize: 13 }}>{MEDIA_TYPE_META[t].plural}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {!isConfigured ? (
        <Empty title="App not configured">Add EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY and EXPO_PUBLIC_API_URL to apps/mobile/.env.</Empty>
      ) : loading ? (
        <ActivityIndicator color={colours.accent} style={{ marginTop: space(10) }} />
      ) : current?.error ? (
        <Empty title="Search didn't work">{current.error}</Empty>
      ) : !searchable ? (
        <Empty title="Find something to track">Type at least two characters to search.</Empty>
      ) : current && current.items.length === 0 ? (
        <Empty title="No results">Try another spelling or media type.</Empty>
      ) : (
        <FlatList
          data={current?.items ?? []}
          keyExtractor={(r) => `${r.source}:${r.externalId}`}
          numColumns={3}
          contentContainerStyle={{ paddingHorizontal: space(4), paddingBottom: space(8), gap: space(3) }}
          columnWrapperStyle={{ gap: space(3) }}
          renderItem={({ item }) => (
            <Link href={{ pathname: "/media/[source]/[id]", params: { source: item.source, id: item.externalId } }} asChild>
              <Pressable style={{ flex: 1 / 3, gap: space(1) }} accessibilityLabel={item.title}>
                <Poster uri={item.posterUrl} title={item.title} />
                <Text style={{ color: colours.foreground, fontSize: 12, fontWeight: "500" }} numberOfLines={2}>{item.title}</Text>
                <Text style={{ color: colours.muted, fontSize: 11 }}>{item.year ?? "Year unknown"}</Text>
              </Pressable>
            </Link>
          )}
        />
      )}
    </View>
  );
}
