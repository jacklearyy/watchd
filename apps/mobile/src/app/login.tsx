import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native";
import { Button, Field, styles } from "@/components/ui";
import { isConfigured } from "@/lib/config";
import { supabase } from "@/lib/supabase";
import { colours, space } from "@/lib/theme";

export default function LoginScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ error?: string; info?: string }>({});

  async function submit() {
    if (!isConfigured) return setMessage({ error: "The app isn't configured yet." });
    if (password.length < 8) return setMessage({ error: "Password must be at least 8 characters." });
    if (mode === "signup" && !/^[a-z0-9_]{3,30}$/.test(username)) {
      return setMessage({ error: "Username must be 3–30 lowercase letters, numbers or underscores." });
    }
    setBusy(true);
    setMessage({});
    const { data, error } =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username, display_name: username } } });
    setBusy(false);
    if (error) return setMessage({ error: error.message });
    if (!data.session) return setMessage({ info: "Check your email to confirm your account, then sign in." });
    router.back();
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.screen, { padding: space(6), gap: space(4), justifyContent: "center" }]}>
      <Text style={[styles.h1, { textAlign: "center" }]}>watchd<Text style={{ color: colours.accent }}>.</Text></Text>
      {mode === "signup" && <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoComplete="username" />}
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === "login" ? "current-password" : "new-password"} />
      {message.error ? <Text style={{ color: colours.danger }}>{message.error}</Text> : null}
      {message.info ? <Text style={{ color: colours.accent }}>{message.info}</Text> : null}
      <Button label={mode === "login" ? "Sign in" : "Create account"} onPress={submit} loading={busy} />
      <Pressable onPress={() => { setMode(mode === "login" ? "signup" : "login"); setMessage({}); }} accessibilityRole="button">
        <Text style={{ color: colours.accent, textAlign: "center" }}>
          {mode === "login" ? "New to Watchd? Create an account" : "Already have an account? Sign in"}
        </Text>
      </Pressable>
    </KeyboardAvoidingView>
  );
}
