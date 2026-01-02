// components/auth/CriiptoLoginScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Button,
  Alert,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import * as Linking from "expo-linking";
import { useCriiptoVerify } from "@criipto/verify-expo";

import { supabase } from "../../../supabase";

export default function CriiptoLoginScreen() {
  const { login, claims, logout: criiptoLogout, error } = useCriiptoVerify();

  const [busy, setBusy] = useState(false);
  const [sessionUser, setSessionUser] = useState(null);

  // Deep link callback (skal matche Criipto "Callback URLs")
  const redirectUri = useMemo(() => Linking.createURL("auth/callback"), []);

  // MitID “acrValues” – substantial er det almindelige niveau for MitID login
  const ACR_MITID = "urn:grn:authn:dk:mitid:substantial";

  // Hold UI opdateret med Supabase session
  useEffect(() => {
    let alive = true;

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (alive) setSessionUser(data?.session?.user ?? null);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) setSessionUser(session?.user ?? null);
    });

    return () => {
      alive = false;
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  const exchangeCriiptoToSupabase = useCallback(async (idToken) => {
    /**
     * For at "logge ind i Supabase" med MitID/Criipto kræver du et backend step
     * der kan validere id_token og udstede en Supabase-session.
     *
     * Her forventer vi en Supabase Edge Function:
     *   supabase.functions.invoke("criipto-login", { body: { id_token } })
     * som returnerer:
     *   { access_token, refresh_token }
     */
    const { data, error: fnError } = await supabase.functions.invoke("criipto-login", {
      body: {
        id_token: idToken,
        // evt. ekstra debugging/metadata:
        claims: claims ?? null,
        redirect_uri: redirectUri,
      },
    });

    if (fnError) throw fnError;
    if (!data?.access_token || !data?.refresh_token) {
      throw new Error("Edge function returnerede ikke access_token/refresh_token.");
    }

    const { error: setErr } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    if (setErr) throw setErr;

    return true;
  }, [claims, redirectUri]);

  const onLogin = useCallback(async () => {
    setBusy(true);
    try {
      const result = await login(ACR_MITID, redirectUri);

      // Criipto returnerer typisk et id_token (enten som string eller i et objekt)
      const idToken =
        (typeof result === "string" && result) ||
        result?.id_token ||
        result?.idToken ||
        result?.token ||
        null;

      if (!idToken || typeof idToken !== "string") {
        throw new Error(
          "Kunne ikke finde id_token fra Criipto. Log output i console og tjek result-format."
        );
      }

      // ✅ Exchange til Supabase session (via Edge Function)
      await exchangeCriiptoToSupabase(idToken);

      Alert.alert("Login OK", "✅ Du er nu logget ind (Supabase) med MitID.");
      console.log("Criipto result:", result);
      console.log("Criipto claims:", claims);
    } catch (e) {
      console.error("CriiptoLogin error:", e);
      Alert.alert("Login fejl", e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }, [ACR_MITID, redirectUri, login, claims, exchangeCriiptoToSupabase]);

  const onLogout = useCallback(async () => {
    setBusy(true);
    try {
      // Log ud begge steder (Criipto + Supabase)
      await supabase.auth.signOut();
      await criiptoLogout?.();
      Alert.alert("Logget ud", "✅ Du er nu logget ud.");
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke logge ud.");
    } finally {
      setBusy(false);
    }
  }, [criiptoLogout]);

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flex: 1, padding: 24, gap: 16, justifyContent: "center" }}>
        <Text style={{ fontSize: 22, fontWeight: "800" }}>
          Log ind med MitID (Criipto → Supabase)
        </Text>

        <Text style={{ color: "#6B7280" }}>
          Redirect URI:{" "}
          <Text selectable style={{ fontWeight: "700" }}>
            {redirectUri}
          </Text>
        </Text>

        {busy ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <ActivityIndicator />
            <Text>Arbejder…</Text>
          </View>
        ) : null}

        <Button title="Login med MitID" onPress={onLogin} disabled={busy} />

        {error ? (
          <Text style={{ color: "red" }}>Criipto fejl: {String(error)}</Text>
        ) : null}

        <View style={{ marginTop: 8 }}>
          <Text style={{ fontWeight: "700" }}>Supabase session:</Text>
          <Text selectable style={{ color: "#111827" }}>
            {sessionUser
              ? `✅ ${sessionUser.email || sessionUser.id}`
              : "— ikke logget ind —"}
          </Text>
        </View>

        {claims ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ fontWeight: "700" }}>Claims:</Text>
            <Text selectable>{JSON.stringify(claims, null, 2)}</Text>
          </View>
        ) : null}

        <Button title="Log ud" onPress={onLogout} disabled={busy} />
      </View>
    </ScrollView>
  );
}
