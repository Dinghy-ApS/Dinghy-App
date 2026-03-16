import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import * as Linking from "expo-linking";
import { supabase } from "../../../supabase";
import styles from "../../../styles/shared/profile/newPasswordStyles";
import PasswordInput from "./PasswordInput";

function decodePlus(str = "") {
  // Supabase kan sende error_description med + for spaces
  return String(str).replace(/\+/g, " ");
}

function parseParams(str = "") {
  return str.split("&").reduce((acc, part) => {
    const [k, v] = part.split("=");
    if (!k) return acc;
    acc[decodeURIComponent(k)] = decodeURIComponent(decodePlus(v || ""));
    return acc;
  }, {});
}

function unwrapRedirectUrl(url) {
  const parsed = Linking.parse(url);
  const qp = parsed?.queryParams ?? {};

  if (qp?.redirect_url) {
    // expo-linking kan allerede have decoded noget; vi prøver robust
    const raw = String(qp.redirect_url);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  return url;
}

async function applySessionFromUrl(url) {
  const effectiveUrl = unwrapRedirectUrl(url);

  // ✅ Hvis vi allerede HAR en session (fx fordi URL blev behandlet én gang),
  // så skal vi ikke forsøge at exchange/verify igen.
  const existing = await supabase.auth.getSession();
  if (existing?.data?.session) return true;

  const parsed = Linking.parse(effectiveUrl);
  const qp = parsed?.queryParams ?? {};

  // 0) Supabase fejl i query (typisk når link allerede er brugt/udløbet)
  const queryError =
    qp?.error_description || qp?.error || qp?.error_code || qp?.message || null;

  if (queryError) {
    throw new Error(decodePlus(String(queryError)));
  }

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

  // 3) Implicit tokens i hash: #access_token=...&refresh_token=...
  const hash = effectiveUrl.split("#")[1] || "";
  const hashParams = parseParams(hash);

  if (hashParams.error || hashParams.error_code) {
    throw new Error(
      decodePlus(hashParams.error_description) ||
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

  // ✅ Dedupe: så vi ikke behandler samme URL 2 gange på iOS
  const lastHandledUrlRef = useRef(null);
  const inFlightRef = useRef(false);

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

      // Dedupe (samme URL kan komme fra både getInitialURL og event)
      if (lastHandledUrlRef.current === url) return;
      lastHandledUrlRef.current = url;

      // Undgå overlap (to triggers næsten samtidigt)
      if (inFlightRef.current) return;
      inFlightRef.current = true;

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
        setMsg({
          type: "error",
          text: e?.message || "Kunne ikke læse reset-link.",
        });
      } finally {
        inFlightRef.current = false;
        if (mounted) setCheckingLink(false);
      }
    };

    Linking.getInitialURL().then(handleUrl);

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
    if (!/[A-Z]/.test(password)) return false;
    if (!/[0-9]/.test(password)) return false;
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
      setMsg({ type: "error", text: "Adgangskoden skal være mindst 8 tegn, have stort bogstav og tal. Sørg for at de to kodeord matcher." });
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
        <View
          style={[
            styles.banner,
            msg.type === "success" ? styles.bannerSuccess : styles.bannerError,
          ]}
        >
          <Text style={styles.bannerText}>{msg.text}</Text>
        </View>
      ) : null}

      <PasswordInput
        value={password}
        onChangeText={setPassword}
        placeholder="Ny adgangskode (min. 8 tegn)"
        textContentType="newPassword"
        editable={!loading && hasSession}
        showStrength
        returnKeyType="next"
        blurOnSubmit={false}
      />

      <PasswordInput
        value={password2}
        onChangeText={setPassword2}
        placeholder="Gentag ny adgangskode"
        textContentType="newPassword"
        editable={!loading && hasSession}
        returnKeyType="done"
        onSubmitEditing={onSave}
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
