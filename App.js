import "react-native-gesture-handler";
// import "./sentry";

import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import AsyncStorage from "@react-native-async-storage/async-storage";

/* Auth */
import {
  getSession,
  onAuthStateChange,
  getUserRole,
  exchangeCodeForSession,
} from "./services/authService";

/* Stripe */
import { StripeProvider } from "@stripe/stripe-react-native";

/* Criipto */
import { CriiptoVerifyProvider } from "@criipto/verify-expo";

/* Linking config */
import { linking as linkingConfig } from "./navigation/linking";

/* Shared (auth) */
import LoginScreen from "./components/shared/profile/LoginScreen";
import SignUpScreen from "./components/shared/profile/SignUpScreen";
import PasswordResetScreen from "./components/shared/profile/PasswordResetScreen";
import NewPasswordScreen from "./components/shared/profile/NewPasswordScreen";
import VerifyEmailScreen from "./components/shared/profile/VerifyEmailScreen";

/* Owner payments */
import PaymentPendingScreen from "./components/boatowners/payments/PaymentPendingScreen";

/* ---- env/extra ---- */
const extra = Constants.expoConfig?.extra ?? {};

const STRIPE_PUBLISHABLE_KEY =
  extra.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
  process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
  "";

const CRIIPTO_DOMAIN =
  extra.EXPO_PUBLIC_CRIIPTO_DOMAIN || process.env.EXPO_PUBLIC_CRIIPTO_DOMAIN || "";

const CRIIPTO_CLIENT_ID =
  extra.EXPO_PUBLIC_CRIIPTO_CLIENT_ID || process.env.EXPO_PUBLIC_CRIIPTO_CLIENT_ID || "";

const Stack = createNativeStackNavigator();

function isEmailVerified(u) {
  return !!u?.email_confirmed_at;
}

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState(null);

  // Persisted “hold user on verify screen”
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const setPending = async (email) => {
      const value = email || null;
      if (!cancelled) setPendingVerifyEmail(value);
      try {
        if (value) await AsyncStorage.setItem("pending_verify_email", value);
        else await AsyncStorage.removeItem("pending_verify_email");
      } catch (_) {}
    };

    const buildUser = async (session) => {
      if (!session?.user) return null;
      const u = session.user;

      // Ikke verified: sæt pending + ingen rolle
      if (!isEmailVerified(u)) {
        await setPending(u?.email || null);
        return { ...u, role: null };
      }

      const role = await getUserRole(u.id);
      return { ...u, role: role || null };
    };

    const init = async () => {
      try {
        // Load persisted pending first
        const stored = await AsyncStorage.getItem("pending_verify_email");
        if (!cancelled) setPendingVerifyEmail(stored || null);

        const session = await getSession();
        const nextUser = await buildUser(session);

        if (!cancelled) {
          setUser(nextUser);

          // Verified -> ryd pending
          if (nextUser?.email_confirmed_at) await setPending(null);
        }
      } catch (err) {
        console.error("Auth bootstrap fejl:", err);
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setInitializing(false);
      }
    };

    init();

    const sub = onAuthStateChange(async (_event, session) => {
      try {
        const nextUser = await buildUser(session);

        if (!cancelled) {
          setUser(nextUser);

          // Verified -> ryd pending
          if (nextUser?.email_confirmed_at) await setPending(null);

          // Hvis session bliver null, behold pending fra storage/state (så verify ikke blinker væk)
          if (!nextUser) {
            const stored = await AsyncStorage.getItem("pending_verify_email");
            if (!cancelled) setPendingVerifyEmail(stored || pendingVerifyEmail || null);
          }
        }
      } catch (err) {
        console.error("Auth state change fejl:", err);
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setInitializing(false);
      }
    });

    return () => {
      cancelled = true;
      sub?.unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep link handler: vigtig for auth/callback
  useEffect(() => {
    let mounted = true;

    const handleUrl = async (url) => {
      if (!url) return;

      const parsed = Linking.parse(url);
      const path = parsed?.path || "";

      if (!path.startsWith("auth/callback")) return;

      try {
        await exchangeCodeForSession(url);
      } catch (e) {
        console.warn("[auth] exchangeCodeForSession failed:", e?.message || e);
      } finally {
        if (mounted) setInitializing(false);
      }
    };

    Linking.getInitialURL().then((url) => handleUrl(url));
    const sub = Linking.addEventListener("url", ({ url }) => handleUrl(url));

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  if (initializing) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color="#0B5FA5" />
      </View>
    );
  }

  const mustVerifyEmail = (!!user && !isEmailVerified(user)) || !!pendingVerifyEmail;

  return (
    <CriiptoVerifyProvider domain={CRIIPTO_DOMAIN} clientID={CRIIPTO_CLIENT_ID}>
      <StripeProvider
        publishableKey={STRIPE_PUBLISHABLE_KEY}
        merchantIdentifier="merchant.com.harborhub.test"
      >
        <NavigationContainer linking={linkingConfig}>
          <Stack.Navigator
            screenOptions={{
              headerShadowVisible: false,
              headerBackTitleVisible: false,
              headerTitleAlign: "center",
            }}
          >
            {mustVerifyEmail ? (
              <>
                <Stack.Screen
                  name="VerifyEmail"
                  component={VerifyEmailScreen}
                  initialParams={{ email: pendingVerifyEmail || user?.email || "", pending: true }}
                  options={{ title: "Bekræft din email" }}
                />

                <Stack.Screen
                  name="NewPassword"
                  component={NewPasswordScreen}
                  options={{ title: "Ny adgangskode" }}
                />
              </>
            ) : user ? (
              user.role === "owner" ? (
                <>
                  <Stack.Screen
                    name="OwnerRoot"
                    options={{ headerShown: false }}
                    getComponent={() =>
                      require("./components/boatowners/navigation/OwnerTabs").default
                    }
                  />

                  <Stack.Screen
                    name="OwnerBoatForm"
                    options={{ title: "Tilføj båd" }}
                    getComponent={() =>
                      require("./components/boatowners/profile/OwnerBoatFormScreen").default
                    }
                  />
                  <Stack.Screen
                    name="OwnerBoats"
                    options={{ title: "Mine både" }}
                    getComponent={() =>
                      require("./components/boatowners/profile/OwnerBoatsScreen").default
                    }
                  />
                  <Stack.Screen
                    name="OwnerPersonalDetails"
                    options={{ title: "Personlige detaljer" }}
                    getComponent={() =>
                      require("./components/boatowners/profile/OwnerPersonalDetailsScreen").default
                    }
                  />
                  <Stack.Screen
                    name="OwnerHistory"
                    options={{ title: "Afsluttede opgaver" }}
                    getComponent={() =>
                      require("./components/boatowners/profile/OwnerHistoryScreen").default
                    }
                  />
                  <Stack.Screen
                    name="OwnerChatBot"
                    options={{ title: "Chatbot" }}
                    getComponent={() =>
                      require("./components/boatowners/profile/OwnerChatBotScreen").default
                    }
                  />

                  <Stack.Screen
                    name="RequestBids"
                    options={{ title: "Bud på opgaven" }}
                    getComponent={() =>
                      require("./components/boatowners/requests/RequestBidsScreen").default
                    }
                  />

                  <Stack.Screen
                    name="JobDetail"
                    options={{ title: "Jobdetaljer" }}
                    getComponent={() =>
                      require("./components/mechanics/requests/JobDetailScreen").default
                    }
                  />

                  <Stack.Screen
                    name="MapPicker"
                    options={{ title: "Vælg placering" }}
                    getComponent={() =>
                      require("./components/shared/maps/MapPickerScreen").default
                    }
                  />
                  <Stack.Screen
                    name="Chat"
                    options={{ title: "Chat" }}
                    getComponent={() => require("./components/shared/chat/ChatScreen").default}
                  />

                  <Stack.Screen
                    name="OwnerCheckout"
                    options={{ title: "Betaling (TEST)" }}
                    getComponent={() =>
                      require("./components/boatowners/payments/OwnerCheckoutScreen").default
                    }
                  />
                  <Stack.Screen
                    name="PaymentPending"
                    component={PaymentPendingScreen}
                    options={{ title: "Betaling afventer" }}
                  />

                  <Stack.Screen
                    name="LeaveReview"
                    options={{ title: "Giv anmeldelse" }}
                    getComponent={() =>
                      require("./components/boatowners/reviews/LeaveReviewScreen").default
                    }
                  />

                  <Stack.Screen
                    name="OwnerHelpLegal"
                    options={{ title: "Hjælp & juridisk" }}
                    getComponent={() =>
                      require("./components/boatowners/profile/OwnerHelpLegalScreen").default
                    }
                  />
                  <Stack.Screen
                    name="OwnerAccountSettings"
                    options={{ title: "Kontoindstillinger" }}
                    getComponent={() =>
                      require("./components/boatowners/profile/OwnerAccountSettingsScreen").default
                    }
                  />

<<<<<<< HEAD
=======
                  {/* ===== Owner: servicebook ===== */}
>>>>>>> 9b18298 (Zoom changes)
                  <Stack.Screen
                    name="OwnerServiceBookHome"
                    options={{ title: "Digital servicebog" }}
                    getComponent={() =>
                      require("./components/boatowners/servicebook/OwnerServiceBookHomeScreen")
                        .default
                    }
                  />
                  <Stack.Screen
                    name="OwnerServiceBookTimeline"
                    options={{ title: "Servicebog" }}
                    getComponent={() =>
                      require("./components/boatowners/servicebook/OwnerServiceBookTimelineScreen")
                        .default
                    }
                  />
                  <Stack.Screen
                    name="OwnerServiceBookEntry"
                    options={{ title: "Service log" }}
                    getComponent={() =>
                      require("./components/boatowners/servicebook/OwnerServiceBookEntryScreen")
                        .default
                    }
                  />
<<<<<<< HEAD

                  <Stack.Screen
                    name="NewPassword"
                    component={NewPasswordScreen}
                    options={{ title: "Ny adgangskode" }}
                  />
=======
>>>>>>> 9b18298 (Zoom changes)
                </>
              ) : (
                <>
                  <Stack.Screen
                    name="ProviderRoot"
                    options={{ headerShown: false }}
                    getComponent={() =>
                      require("./components/mechanics/navigation/ProviderTabs").default
                    }
                  />

                  <Stack.Screen
                    name="ProviderFiltersHome"
                    options={{ title: "Filtre" }}
                    getComponent={() =>
                      require("./components/mechanics/requests/requestsfeed/ProviderFiltersHomeScreen")
                        .default
                    }
                  />
                  <Stack.Screen
                    name="ProviderLocationRadius"
                    options={{ title: "Sted & radius" }}
                    getComponent={() =>
                      require("./components/mechanics/requests/requestsfeed/ProviderLocationRadiusScreen")
                        .default
                    }
                  />
                  <Stack.Screen
                    name="ProviderJobTypes"
                    options={{ title: "Typer af opgaver" }}
                    getComponent={() =>
                      require("./components/mechanics/requests/requestsfeed/ProviderJobTypesScreen")
                        .default
                    }
                  />

                  <Stack.Screen
                    name="JobDetail"
                    options={{ title: "Jobdetaljer" }}
                    getComponent={() =>
                      require("./components/mechanics/requests/JobDetailScreen").default
                    }
                  />

                  <Stack.Screen
                    name="FinishJob"
                    options={{ title: "Dokumentér & afslut" }}
                    getComponent={() =>
                      require("./components/mechanics/requests/FinishJobScreen").default
                    }
                  />
<<<<<<< HEAD
=======

>>>>>>> 9b18298 (Zoom changes)
                  <Stack.Screen
                    name="ProviderCalendar"
                    options={{ title: "Kalender" }}
                    getComponent={() =>
                      require("./components/mechanics/profile/ProviderCalendarScreen").default
                    }
                  />
                  <Stack.Screen
                    name="ProviderPayouts"
                    options={{ title: "Udbetalinger" }}
                    getComponent={() =>
                      require("./components/mechanics/profile/ProviderPayoutsScreen").default
                    }
                  />
                  <Stack.Screen
                    name="ProviderReviews"
                    options={{ title: "Anmeldelser" }}
                    getComponent={() =>
                      require("./components/mechanics/profile/ProviderReviewsScreen").default
                    }
                  />
                  <Stack.Screen
                    name="ProviderCompletedJobs"
                    options={{ title: "Færdige jobs" }}
                    getComponent={() =>
                      require("./components/mechanics/profile/ProviderCompletedJobsScreen")
                        .default
                    }
                  />
                  <Stack.Screen
                    name="ProviderIdentity"
                    options={{ title: "Identitet" }}
                    getComponent={() =>
                      require("./components/mechanics/profile/ProviderIdentityScreen").default
                    }
                  />
                  <Stack.Screen
                    name="ProviderAccountSettings"
                    options={{ title: "Kontoinstillinger" }}
                    getComponent={() =>
                      require("./components/mechanics/profile/ProviderAccountSettingsScreen")
                        .default
                    }
                  />
                  <Stack.Screen
                    name="ProviderHelpLegal"
                    options={{ title: "Hjælp & juridisk" }}
                    getComponent={() =>
                      require("./components/mechanics/profile/ProviderHelpLegalScreen").default
                    }
                  />

                  <Stack.Screen
                    name="MapPicker"
                    options={{ title: "Vælg placering" }}
                    getComponent={() =>
                      require("./components/shared/maps/MapPickerScreen").default
                    }
                  />
                  <Stack.Screen
                    name="ChooseWork"
                    options={{ headerShown: false }}
                    getComponent={() =>
                      require("./components/mechanics/requests/ChooseWorkScreen").default
                    }
                  />
                  <Stack.Screen
                    name="Chat"
                    options={{ title: "Chat" }}
                    getComponent={() => require("./components/shared/chat/ChatScreen").default}
                  />

                  <Stack.Screen
                    name="NewPassword"
                    component={NewPasswordScreen}
                    options={{ title: "Ny adgangskode" }}
                  />
                </>
              )
            ) : (
              <>
                <Stack.Screen
                  name="LoginScreen"
                  component={LoginScreen}
                  options={{ title: "Log ind" }}
                />
                <Stack.Screen
                  name="SignUp"
                  component={SignUpScreen}
                  options={{ title: "Opret konto" }}
                />

                <Stack.Screen
                  name="VerifyEmail"
                  component={VerifyEmailScreen}
                  options={{ title: "Bekræft din email" }}
                />

                <Stack.Screen
                  name="PasswordReset"
                  component={PasswordResetScreen}
                  options={{ title: "Nulstil kodeord" }}
                />

                <Stack.Screen
                  name="NewPassword"
                  component={NewPasswordScreen}
                  options={{ title: "Ny adgangskode" }}
                />

                <Stack.Screen
                  name="AuthCallback"
                  component={VerifyEmailScreen}
                  options={{ title: "Bekræfter..." }}
                />
              </>
            )}
<<<<<<< HEAD
=======

            {/* ✅ VIEWERS: Globale screens (virker for owner + provider) */}
            <Stack.Screen
              name="RequestMediaViewer"
              options={{ headerShown: false, presentation: "modal" }}
              getComponent={() =>
                require("./components/mechanics/requests/RequestMediaViewerScreen").default
              }
            />
            <Stack.Screen
              name="RequestVideoViewer"
              options={{ headerShown: false, presentation: "modal" }}
              getComponent={() =>
                require("./components/mechanics/requests/RequestMediaViewerScreen")
                  .RequestVideoViewerScreen
              }
            />

            {/* VIGTIGT: Altid tilgængelig for deep links (også når logget ind) */}
            {user ? (
              <Stack.Screen
                name="NewPassword"
                component={NewPasswordScreen}
                options={{ title: "Ny adgangskode" }}
              />
            ) : null}
>>>>>>> 9b18298 (Zoom changes)
          </Stack.Navigator>
        </NavigationContainer>
      </StripeProvider>
    </CriiptoVerifyProvider>
  );
}