import { LIBRARY_STATUSES, MEDIA_TYPE_META, statusLabel, type LibraryStatus } from "@watchd/core";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { Button, Empty, Poster, styles } from "@/components/ui";
import { api, type MediaDetails } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { colours, space } from "@/lib/theme";

export default function MediaScreen() {
  const { source, id } = useLocalSearchParams<{ source: string; id: string }>();
  const { session } = useAuth();
  const [media, setMedia] = useState<MediaDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<LibraryStatus>("planned");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    api.media(source, id).then(setMedia).catch((e: Error) => setError(e.message));
  }, [source, id]);

  if (error) return <View style={styles.screen}><Empty title="Couldn't load this title">{error}</Empty></View>;
  if (!media) return <View style={styles.screen}><ActivityIndicator color={colours.accent} style={{ marginTop: 120 }} /></View>;

  async function save() {
    setSaving(true);
    setSaved(null);
    try {
      await api.saveToLibrary(media!.source, media!.externalId, status);
      setSaved(`Saved as ${statusLabel(status, media!.type)}`);
    } catch (e) {
      setSaved((e as Error).message);
    }
    setSaving(false);
  }

  const facts = [media.releaseDate ?? media.year, media.episodeCount && `${media.episodeCount} episodes`, media.chapterCount && `${media.chapterCount} chapters`, media.pageCount && `${media.pageCount} pages`, media.runtimeMinutes && `${media.runtimeMinutes} min`, media.status].filter(Boolean);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: space(10) }}>
      <View style={{ height: 220, backgroundColor: colours.surfaceRaised }}>
        {media.backdropUrl ? <Image source={{ uri: media.backdropUrl }} style={{ flex: 1, opacity: 0.6 }} contentFit="cover" /> : null}
      </View>
      <View style={{ flexDirection: "row", gap: space(4), paddingHorizontal: space(4), marginTop: -70 }}>
        <Poster uri={media.posterUrl} title={media.title} width={110} />
        <View style={{ flex: 1, justifyContent: "flex-end", gap: space(1) }}>
          <Text style={{ color: colours.accent, fontSize: 11, fontWeight: "600", letterSpacing: 1 }}>{MEDIA_TYPE_META[media.type].label.toUpperCase()}</Text>
          <Text style={[styles.h1, { fontSize: 22 }]}>{media.title}</Text>
          <Text style={{ color: colours.muted, fontSize: 12 }}>{facts.join(" · ")}</Text>
        </View>
      </View>

      <View style={{ padding: space(4), gap: space(4) }}>
        {session ? (
          <View style={{ gap: space(2) }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {LIBRARY_STATUSES.map((s) => (
                <Pressable key={s} onPress={() => setStatus(s)} accessibilityRole="radio" accessibilityState={{ checked: s === status }}
                  style={{ paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: 999, borderWidth: 1, borderColor: s === status ? colours.accent : colours.border }}>
                  <Text style={{ color: s === status ? colours.foreground : colours.muted, fontSize: 12 }}>{statusLabel(s, media.type)}</Text>
                </Pressable>
              ))}
            </View>
            <Button label="Save to library" onPress={save} loading={saving} />
            {saved ? <Text style={{ color: colours.muted, fontSize: 13 }}>{saved}</Text> : null}
          </View>
        ) : (
          <Button label="Sign in to track this" onPress={() => router.push("/login")} />
        )}

        {media.communityRating != null ? (
          <Text style={styles.text}><Text style={{ fontWeight: "600" }}>{media.communityRating.toFixed(1)}</Text><Text style={{ color: colours.muted }}> / 10 community rating</Text></Text>
        ) : null}
        {media.genres.length ? <Text style={{ color: colours.muted, fontSize: 13 }}>{media.genres.join(" · ")}</Text> : null}
        {media.synopsis ? <Text style={styles.text}>{media.synopsis}</Text> : null}
        {media.credits.length ? (
          <View style={{ gap: space(1) }}>
            <Text style={[styles.label, { marginBottom: space(1) }]}>Cast and crew</Text>
            {media.credits.slice(0, 10).map((p, i) => (
              <Text key={`${p.name}-${i}`} style={{ color: colours.foreground, fontSize: 13 }}>{p.name} <Text style={{ color: colours.muted }}>{p.role}</Text></Text>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}
