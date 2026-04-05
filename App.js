// App.js
import "react-native-gesture-handler";
import * as Sentry from "@sentry/react-native";
import "./sentry";
import { navigationIntegration } from "./sentry";

import React, { useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { Linking as RNLinking, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { supabase } from "./supabase";
import ScreenLoader from "./components/shared/ScreenLoader";
import GlobalAlertHost from "./components/shared/GlobalAlertHost";
import ErrorBoundary from "./components/shared/ErrorBoundary";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { runtimeEnv } from "./config/runtimeEnv";

/* ✅ React Native Paper Provider (NØDVENDIG for PhoneNumberInput/Portal) */
import { Provider as PaperProvider } from "react-native-paper";

/* TanStack Query */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const queryClient = new QueryClient();

/* Auth */
import {
  getSession,
  onAuthStateChange,
  getUserRole,
  logout,
  isOwnerEmailVerificationRequired,
  isProviderEmailVerificationRequired,
} from "./services/authService";
import { getUserTermsStatus, saveTermsAcceptance } from "./services/auth/profiles";
import { setupUserMessageLogging } from "./utils/userMessageLogger";
import { registerAndUpsertPushToken } from "./services/notifications/push";
import {
  SESSION_STATUS,
  useClearSession,
  useSessionStatus,
  useSessionUser,
  useSetSessionInitializing,
  useSetSessionUser,
} from "./stores/useSessionStore";

/* PostHog */
import { PostHogProvider } from "posthog-react-native";
import { posthogClient, identifyUser } from "./lib/analytics";

/* Stripe */
import { StripeProvider } from "@stripe/stripe-react-native";

/* Criipto */
import { CriiptoVerifyProvider } from "@criipto/verify-expo";

/* Linking config */
import { linking as linkingConfig } from "./navigation/linking";

/* Shared (auth) — nyt OTP-flow */
import AuthLandingScreen from "./components/shared/profile/AuthLandingScreen";
import AuthOTPScreen from "./components/shared/profile/AuthOTPScreen";
import EmailConfirmScreen from "./components/shared/profile/EmailConfirmScreen";
import CompleteProfileScreen from "./components/shared/profile/CompleteProfileScreen";

/* Legacy screens (beholdes til deep-link password reset) */
import NewPasswordScreen from "./components/shared/profile/NewPasswordScreen";

/* Owner payments */
import PaymentPendingScreen from "./components/boatowners/payments/PaymentPendingScreen";

/* Onboarding help */
import OnboardingHelpScreen from "./components/mechanics/onboarding/OnboardingHelpScreen";

/* ---- validated runtime env ---- */
const STRIPE_PUBLISHABLE_KEY = runtimeEnv.stripePublishableKey;
const CRIIPTO_DOMAIN = runtimeEnv.criiptoDomain;
const CRIIPTO_CLIENT_ID = runtimeEnv.criiptoClientId;

const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();

setupUserMessageLogging();

function App() {
  const sessionStatus = useSessionStatus();
  const user = useSessionUser();
  const setSessionInitializing = useSetSessionInitializing();
  const setSessionUser = useSetSessionUser();
  const clearSession = useClearSession();
  const requireOwnerEmailVerification = isOwnerEmailVerificationRequired();
  const requireProviderEmailVerification = isProviderEmailVerificationRequired();
  const [showTermsModal, setShowTermsModal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSessionInitializing();

    // Dette id øges hver gang vi starter en ny auth-håndtering.
    // Kun den seneste må opdatere state.
    let runId = 0;

    const normalizeRole = (r) => (r === "owner" || r === "provider" ? r : null);

    const buildUser = async (session) => {
      if (!session?.user) return null;

      const u = session.user;
      const role = normalizeRole(await getUserRole(u.id));
      const emailVerified = !!u?.email_confirmed_at;

      const requiresEmailVerification =
        (role === "owner" && requireOwnerEmailVerification) ||
        (role === "provider" && requireProviderEmailVerification);

      if (requiresEmailVerification && !emailVerified) {
        try {
          await logout();
        } catch {
          // ignore logout errors
        }
        return null;
      }

      return { ...u, role };
    };

    const handleSession = async (session) => {
      const myRun = ++runId;

      try {
        const nextUser = await buildUser(session);

        // Ignorér hvis der er kommet en nyere auth-event imens
        if (cancelled || myRun !== runId) return;

        setSessionUser(nextUser);
      } catch (err) {
        console.error("Auth bootstrap/state fejl:", err);

        if (cancelled || myRun !== runId) return;

        clearSession();
      }
    };

    // Init (første session)
    (async () => {
      try {
        const session = await getSession();
        await handleSession(session);
      } catch (err) {
        console.error("Auth init fejl:", err);
        clearSession();
      }
    })();

    // Lyt på auth ændringer
    const sub = onAuthStateChange(async (_event, session) => {
      await handleSession(session);
    });

    return () => {
      cancelled = true;
      sub?.unsubscribe?.();
    };
  }, [
    clearSession,
    requireOwnerEmailVerification,
    requireProviderEmailVerification,
    setSessionInitializing,
    setSessionUser,
  ]);

  // Håndter dinghy://auth/callback?code=... deep links (Google OAuth fallback)
  useEffect(() => {
    async function handleUrl(url) {
      if (!url) return;
      if (!url.includes("auth/callback")) return;
      try {
        const parsed = new URL(url);
        const code = parsed.searchParams.get("code");
        if (code) {
          await supabase.auth.exchangeCodeForSession(code);
        }
      } catch (e) {
        console.warn("[DeepLink] auth/callback fejl:", e?.message || e);
      }
    }

    // Appen åbnedes via deep link (baggrunden → forgrunden)
    const sub = Linking.addEventListener("url", ({ url }) => handleUrl(url));

    // Appen var lukket og åbnedes direkte via deep link
    Linking.getInitialURL().then(handleUrl);

    return () => sub.remove();
  }, []);

  // Vis terms-modal for eksisterende brugere der mangler accept
  useEffect(() => {
    if (!user?.id || !user?.role) return;

    let cancelled = false;
    (async () => {
      try {
        const status = await getUserTermsStatus(user.id);
        if (cancelled) return;
        if (!status?.terms_accepted_at) {
          setShowTermsModal(true);
        }
      } catch (e) {
        console.warn("[Terms] Fejl ved check af terms-status:", e?.message || e);
      }
    })();

    return () => { cancelled = true; };
  }, [user?.id, user?.role]);

  // Identify user in PostHog when session is established
  useEffect(() => {
    if (user?.id) {
      identifyUser(user);
    }
  }, [user?.id, user?.role]);

  // Registrer push-token globalt, så vi ikke afhænger af at brugeren åbner beskedskærmen.
  useEffect(() => {
    if (!user?.id) return;

    let cancelled = false;

    (async () => {
      try {
        const res = await registerAndUpsertPushToken();
        if (cancelled) return;

        if (res?.ok) {
          console.log("[Push] Expo token:", res.token);
        } else {
          console.warn("[Push] register skipped:", res?.reason || "Ukendt årsag");
        }
      } catch (e) {
        if (cancelled) return;
        console.warn("[Push] register error:", e?.message || e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  if (sessionStatus === SESSION_STATUS.INITIALIZING) {
    return <ScreenLoader message="Starter Dinghy\u2026" />;
  }

  return (
    <PostHogProvider client={posthogClient} autocapture={{ captureLifecycleEvents: true, captureDeepLinks: true }}>
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
    <PaperProvider>
      <CriiptoVerifyProvider domain={CRIIPTO_DOMAIN} clientID={CRIIPTO_CLIENT_ID}>
        <StripeProvider
          publishableKey={STRIPE_PUBLISHABLE_KEY}
          merchantIdentifier="merchant.com.dinghy.test"
        >
          <NavigationContainer
            ref={navigationRef}
            linking={linkingConfig}
            onReady={() => navigationIntegration?.registerNavigationContainer(navigationRef)}
          >
            <Stack.Navigator
              screenOptions={{
                headerShadowVisible: false,
                headerBackTitleVisible: false,
                headerBackButtonDisplayMode: "minimal",
                headerTitleAlign: "center",
              }}
            >
              {user ? (
                // ✅ Hvis user er logget ind (fx via Apple) men mangler rolle => fuldfør profil først
                !user.role ? (
                  <>
                    <Stack.Screen
                      name="CompleteProfile"
                      component={CompleteProfileScreen}
                      initialParams={{
                        fromMethod:
                          user.app_metadata?.provider === "google"
                            ? "google"
                            : user.app_metadata?.provider === "apple"
                            ? "apple"
                            : "email",
                        prefillName:
                          user.user_metadata?.full_name ||
                          user.user_metadata?.name ||
                          null,
                        prefillEmail: user.email || null,
                      }}
                      options={{
                        headerShown: false,
                      }}
                    />
                  </>
                ) : user.role === "owner" ? (
                  <>
                    {/* ===== Owner root tabs ===== */}
                    <Stack.Screen
                      name="OwnerRoot"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/boatowners/navigation/OwnerTabs").default
                      }
                    />

                    {/* ===== Owner: profile (stack push) ===== */}
                    <Stack.Screen
                      name="OwnerBoatForm"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/profile/OwnerBoatFormScreen").default
                      }
                    />
                    <Stack.Screen
                      name="OwnerBoats"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/profile/OwnerBoatsScreen").default
                      }
                    />
                    <Stack.Screen
                      name="OwnerPersonalDetails"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/profile/OwnerPersonalDetailsScreen").default
                      }
                    />
                    <Stack.Screen
                      name="OwnerDefaultLocationEdit"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/onboarding/OwnerNeedsOnboardingScreen").default
                      }
                    />
                    <Stack.Screen
                      name="OwnerHistory"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/profile/OwnerHistoryScreen").default
                      }
                    />
                    <Stack.Screen
                      name="OwnerChatBot"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/profile/OwnerChatBotScreen").default
                      }
                    />

                    {/* ✅ Reuse samme JobDetail for owner viewAs */}
                    <Stack.Screen
                      name="JobDetail"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/shared/requests/JobDetails/JobDetailScreen").default
                      }
                    />

                    {/* ✅ NEW: EditRequest (owner redigér opgave) */}
                    <Stack.Screen
                      name="EditRequest"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/boatowners/requests/EditRequestScreen").default
                      }
                    />
                    <Stack.Screen
                      name="WinterStorageRequest"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/boatowners/requests/WinterStorageRequestScreen").default
                      }
                    />

                    {/* ✅ BidDetail (owner klikker på bud) */}
                    <Stack.Screen
                      name="BidDetail"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/shared/requests/JobDetails/BidDetailScreen").default
                      }
                    />

                    <Stack.Screen
                      name="JobStatus"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/shared/requests/JobStatus/JobStatusScreen").default
                      }
                    />

                    {/* ===== Shared ===== */}
                    <Stack.Screen
                      name="MapPicker"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/shared/maps/MapPickerScreen").default
                      }
                    />
                    <Stack.Screen
                      name="Chat"
                      options={{ title: "Chat" }}
                      getComponent={() =>
                        require("./components/shared/chat/ChatScreen").default
                      }
                    />

                    {/* ===== Payments ===== */}
                    <Stack.Screen
                      name="OwnerCheckout"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/payments/OwnerCheckoutScreen").default
                      }
                    />
                    <Stack.Screen
                      name="PaymentPending"
                      component={PaymentPendingScreen}
                      options={{ title: "" }}
                    />

                    {/* ===== Reviews ===== */}
                    <Stack.Screen
                      name="LeaveReview"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/reviews/LeaveReviewScreen").default
                      }
                    />
                    <Stack.Screen
                      name="ProviderReviews"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderReviewsScreen").default
                      }
                    />

                    {/* ===== Owner: settings/help ===== */}
                    <Stack.Screen
                      name="OwnerHelpLegal"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/profile/OwnerHelpLegalScreen").default
                      }
                    />
                    <Stack.Screen
                      name="OwnerAccountSettings"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/profile/OwnerAccountSettingsScreen").default
                      }
                    />

                    {/* ===== Owner: servicebook ===== */}
                    <Stack.Screen
                      name="OwnerServiceBookHome"
                      options={{ title: "" }}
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
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/servicebook/OwnerServiceBookEntryScreen")
                          .default
                      }
                    />
                    <Stack.Screen
                      name="OwnerLogRepair"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/boatowners/servicebook/OwnerLogRepairScreen").default
                      }
                    />

                    {/* ✅ Globalt tilgængelig i owner-flow også */}
                    <Stack.Screen
                      name="OnboardingHelp"
                      component={OnboardingHelpScreen}
                      options={{ headerShown: false }}
                    />
                  </>
                ) : (
                  <>
                    {/* ===== Provider root tabs ===== */}
                    <Stack.Screen
                      name="ProviderRoot"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/mechanics/navigation/ProviderTabs").default
                      }
                    />

                    {/* ===== Provider filters (stack push) ===== */}
                    <Stack.Screen
                      name="ProviderFiltersHome"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/requests/requestsfeed/ProviderFiltersHomeScreen")
                          .default
                      }
                    />
                    <Stack.Screen
                      name="ProviderLocationRadius"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/requests/requestsfeed/ProviderLocationRadiusScreen")
                          .default
                      }
                    />
                    <Stack.Screen
                      name="ProviderJobTypes"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/requests/requestsfeed/ProviderJobTypesScreen")
                          .default
                      }
                    />

                    {/* ===== Provider: requests/profile (stack push) ===== */}
                    <Stack.Screen
                      name="JobDetail"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/shared/requests/JobDetails/JobDetailScreen").default
                      }
                    />

                    <Stack.Screen
                      name="PlaceBid"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/shared/requests/JobDetails/PlaceBidScreen").default
                      }
                    />

                    <Stack.Screen
                      name="BidDetail"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/shared/requests/JobDetails/BidDetailScreen").default
                      }
                    />

                    <Stack.Screen
                      name="FinishJob"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/requests/FinishJobScreen").default
                      }
                    />

                    <Stack.Screen
                      name="ProviderCalendar"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderCalendarScreen").default
                      }
                    />
                    <Stack.Screen
                      name="ProviderPayouts"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderPayoutsScreen").default
                      }
                    />
                    <Stack.Screen
                      name="StripeOnboardingPrep"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/mechanics/profile/StripeOnboardingPrepScreen").default
                      }
                    />
                    <Stack.Screen
                      name="ProviderReviews"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderReviewsScreen").default
                      }
                    />
                    <Stack.Screen
                      name="ProviderCompletedJobs"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderCompletedJobsScreen").default
                      }
                    />
                    <Stack.Screen
                      name="ProviderIdentity"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderIdentityScreen").default
                      }
                    />
                    <Stack.Screen
                      name="ProviderAccountSettings"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderAccountSettingsScreen")
                          .default
                      }
                    />
                    <Stack.Screen
                      name="ProviderHelpLegal"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderHelpLegalScreen").default
                      }
                    />

                    <Stack.Screen
                      name="ProviderPersonalDetails"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderPersonalDetailsScreen").default
                      }
                    />
                    <Stack.Screen
                      name="ProviderLocationRadiusEdit"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/requests/requestsfeed/ProviderLocationRadiusScreen")
                          .default
                      }
                    />
                    <Stack.Screen
                      name="ProviderChatBot"
                      options={{ title: "" }}
                      getComponent={() =>
                        require("./components/mechanics/profile/ProviderChatBotScreen").default
                      }
                    />

                    {/* ===== Shared ===== */}
                    <Stack.Screen
                      name="MapPicker"
                      options={{ headerShown: false }}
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
                      name="OnboardingHelp"
                      component={OnboardingHelpScreen}
                      options={{ headerShown: false }}
                    />

                    <Stack.Screen
                      name="Chat"
                      options={{ title: "Chat" }}
                      getComponent={() =>
                        require("./components/shared/chat/ChatScreen").default
                      }
                    />

                    <Stack.Screen
                      name="JobStatus"
                      options={{ headerShown: false }}
                      getComponent={() =>
                        require("./components/shared/requests/JobStatus/JobStatusScreen").default
                      }
                    />
                  </>
                )
              ) : (
                <>
                  <Stack.Screen
                    name="AuthLanding"
                    component={AuthLandingScreen}
                    options={{ headerShown: false }}
                  />
                  <Stack.Screen
                    name="AuthOTP"
                    component={AuthOTPScreen}
                    options={{ headerShown: false }}
                  />
                  <Stack.Screen
                    name="EmailConfirm"
                    component={EmailConfirmScreen}
                    options={{ headerShown: false }}
                  />
                  <Stack.Screen
                    name="NewPassword"
                    component={NewPasswordScreen}
                    options={{ headerShown: false }}
                  />
                </>
              )}

              {/* ✅ GLOBALE SCREENS (virker for owner + provider) */}
              <Stack.Screen
                name="BoatDetails"
                options={{ headerShown: false }}
                getComponent={() =>
                  require("./components/shared/boats/BoatDetails/BoatDetailsScreen").default
                }
              />
              <Stack.Screen
                name="MechanicPortfolioList"
                getComponent={() =>
                  require("./components/shared/requests/JobDetails/MechanicPortfolioListScreen")
                    .default
                }
              />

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
                  require("./components/mechanics/requests/RequestVideoViewerScreen").default
                }
              />

              {user ? (
                <Stack.Screen
                  name="NewPassword"
                  component={NewPasswordScreen}
                  options={{ title: "Ny adgangskode" }}
                />
              ) : null}
            </Stack.Navigator>
          </NavigationContainer>
        </StripeProvider>
      </CriiptoVerifyProvider>
      {/* Global Dinghy-branded alert – erstatter native Alert.alert() overalt */}
      <GlobalAlertHost />

      {/* Terms-modal for eksisterende brugere der mangler accept */}
      <Modal
        visible={showTermsModal}
        transparent
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={ts.overlay}>
          <View style={ts.card}>
            <Text style={ts.title}>Opdaterede vilkår</Text>
            <Text style={ts.body}>
              {"For at fortsætte skal du acceptere vores "}
              <Text
                style={ts.link}
                onPress={() => RNLinking.openURL("https://dinghy.dk/terms.html")}
              >
                Vilkår og betingelser
              </Text>
              {" og "}
              <Text
                style={ts.link}
                onPress={() => RNLinking.openURL("https://dinghy.dk/privacy.html")}
              >
                Privatlivspolitik
              </Text>
              {"."}
            </Text>
            <TouchableOpacity
              style={ts.btn}
              activeOpacity={0.85}
              onPress={async () => {
                setShowTermsModal(false);
                if (user?.id) {
                  await saveTermsAcceptance(user.id);
                }
              }}
            >
              <Text style={ts.btnText}>Accepter og fortsæt</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </PaperProvider>
    </QueryClientProvider>
    </ErrorBoundary>
    </PostHogProvider>
  );
}

const ts = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxWidth: 400,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0D1B2E",
    marginBottom: 12,
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    color: "#5C6E82",
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 24,
  },
  link: {
    color: "#0A84FF",
    textDecorationLine: "underline",
  },
  btn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: "#0A84FF",
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 15,
  },
});

export default Sentry.wrap(App);
