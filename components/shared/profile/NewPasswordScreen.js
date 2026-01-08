// components/shared/profile/NewPasswordScreen.js
import React, { useEffect, useMemo, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from "react-native";
import * as Linking from "expo-linking";
import { supabase } from "../../../supabase";
import styles from "../../../styles/shared/profile/newPasswordStyles";

function parseParams(str = "") {
  return str.split("&").reduce((acc, part) => {
    const [k, v] = part.split("=");
    if (!k) return acc;
    acc[decodeURIComponent(k)] = decodeURIComponent(v || "");
    return acc;
  }, {});
}

async function applySessionFromUrl(url) {
  // PKCE: ...?code=...
  const parsed = Linking.parse(url);
  const code = parsed?.queryParams?.code;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(String(code));
    if (error) throw error;
    return true;
  }

  // Implicit: ...#access_token=...&refresh_token=...
  const hash = url.split("#")[1] || "";
  const hashParams = parseParams(hash);

  // Supabase kan returnere fejl i hash
  if (hashParams.error || hashParams.error_code) {
    throw new Error(
      hashParams.error_description ||
        "Linket er ugyldigt eller udløbet. Bed om et nyt reset-link."
    );
  }

  const access = hashParams.access_token;
  const refresh = hashParams.refresh_token;

  if (!access || !refresh) return false;

  const { error } = await supabase.auth.setSession({
    access_token: String(access),
    refresh_token: String(refresh),
  });
  if (error) throw error;

  return true;
}

export default function NewPasswordScreen({ navigation }) {
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [hasSession, setHasSession] = useState(false);
  const [checkingLink, setCheckingLink] = useState(true);

  useEffect(() => {
    let mounted = true;

    const showMissingSession = () => {
      setHasSession(false);
      setMsg({
        type: "error",
        text:
          "Auth session missing! Åbn reset-linket fra din e-mail på telefonen. (Linket indeholder de tokens, der kræves.)",
      });
    };

    const init = async () => {
      try {
        setCheckingLink(true);

        const url = await Linking.getInitialURL();
        if (!url) {
          if (mounted) showMissingSession();
          return;
        }

        const ok = await applySessionFromUrl(url);
        if (!mounted) return;

        if (ok) {
          setHasSession(true);
          setMsg(null);
        } else {
          showMissingSession();
        }
      } catch (e) {
        if (!mounted) return;
        setHasSession(false);
        setMsg({ type: "error", text: e?.message || "Kunne ikke læse reset-link." });
      } finally {
        if (mounted) setCheckingLink(false);
      }
    };

    init();

    const sub = Linking.addEventListener("url", async ({ url }) => {
      try {
        setCheckingLink(true);
        const ok = await applySessionFromUrl(url);

        if (!mounted) return;

        if (ok) {
          setHasSession(true);
          setMsg(null);
        } else {
          showMissingSession();
        }
      } catch (e) {
        if (!mounted) return;
        setHasSession(false);
        setMsg({ type: "error", text: e?.message || "Kunne ikke læse reset-link." });
      } finally {
        if (mounted) setCheckingLink(false);
      }
    });

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  const canSubmit = useMemo(() => {
    if (!hasSession) return false;
    if (!password || !password2) return false;
    if (password.length < 8) return false;
    if (password !== password2) return false;
    return true;
  }, [hasSession, password, password2]);

  const onSave = async () => {
    setMsg(null);

    if (!hasSession) {
      setMsg({
        type: "error",
        text: "Auth session missing! Åbn reset-linket fra e-mailen igen (eller bed om et nyt).",
      });
      return;
    }

    if (!canSubmit) {
      setMsg({ type: "error", text: "Tjek at passwords matcher og er mindst 8 tegn." });
      return;
    }

    try {
      setLoading(true);

      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      await supabase.auth.signOut();

      setMsg({ type: "success", text: "Adgangskode opdateret ✅ Du kan nu logge ind." });
      navigation.navigate("LoginScreen");
    } catch (e) {
      setMsg({ type: "error", text: e?.message || "Noget gik galt. Prøv igen." });
    } finally {
      setLoading(false);
    }
  };

  const buttonDisabled = loading || checkingLink || !canSubmit;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Vælg ny adgangskode</Text>
      <Text style={styles.subtitle}>Indtast en ny adgangskode til din konto.</Text>

      {msg ? (
        <View style={[styles.banner, msg.type === "success" ? styles.bannerSuccess : styles.bannerError]}>
          <Text style={styles.bannerText}>{msg.text}</Text>
        </View>
      ) : null}

      <TextInput
        style={styles.input}
        placeholder="Ny adgangskode (min. 8 tegn)"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        editable={!loading && hasSession}
      />

      <TextInput
        style={styles.input}
        placeholder="Gentag ny adgangskode"
        value={password2}
        onChangeText={setPassword2}
        secureTextEntry
        editable={!loading && hasSession}
      />

      <TouchableOpacity
        style={[styles.button, buttonDisabled && styles.buttonDisabled]}
        onPress={onSave}
        disabled={buttonDisabled}
        activeOpacity={0.85}
      >
        {loading || checkingLink ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Gem ny adgangskode</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate("LoginScreen")} disabled={loading} activeOpacity={0.85}>
        <Text style={styles.link}>Tilbage til login</Text>
      </TouchableOpacity>
    </View>
  );
}
