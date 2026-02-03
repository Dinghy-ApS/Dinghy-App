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
  const parsed = Linking.parse(url);
  const qp = parsed?.queryParams ?? {};

  // 1) PKCE: ?code=...
  if (qp?.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(String(qp.code));
    if (error) throw error;
    return true;
  }

  // 2) OTP style: ?token_hash=...&type=recovery
  if (qp?.token_hash && qp?.type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: String(qp.token_hash),
      type: String(qp.type),
    });
    if (error) throw error;
    return true;
  }

  // 3) Implicit tokens (kan være query ELLER hash)
  // Fejl kan komme i query
  const queryError = qp?.error_description || qp?.error || qp?.error_code;
  if (queryError) {
    throw new Error(String(queryError));
  }

  const hash = url.split("#")[1] || "";
  const hashParams = parseParams(hash);

  if (hashParams.error || hashParams.error_code) {
    throw new Error(
      hashParams.error_description ||
        "Linket er ugyldigt eller udløbet. Bed om et nyt reset-link."
    );
  }

  const access = qp?.access_token || hashParams.access_token;
  const refresh = qp?.refresh_token || hashParams.refresh_token;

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
          "Linket åbnede ikke korrekt i appen. Åbn reset-linket igen fra emailen på telefonen.",
      });
    };

    const handleUrl = async (url) => {
      if (!url) return showMissingSession();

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
    };

    // 1) initial
    Linking.getInitialURL().then(handleUrl);

    // 2) listener
    const sub = Linking.addEventListener("url", ({ url }) => {
      handleUrl(url);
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
        text: "Ingen aktiv reset-session. Åbn reset-linket igen (eller bed om et nyt).",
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

      // Best practice: log ud efter password update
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
        <View
          style={[
            styles.banner,
            msg.type === "success" ? styles.bannerSuccess : styles.bannerError,
          ]}
        >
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

      <TouchableOpacity
        onPress={() => navigation.navigate("LoginScreen")}
        disabled={loading}
        activeOpacity={0.85}
      >
        <Text style={styles.link}>Tilbage til login</Text>
      </TouchableOpacity>
    </View>
  );
}
