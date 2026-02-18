// components/boatowners/navigation/OwnerTabs.js
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import NewRequestScreen from "../requests/NewRequestScreen";
import OwnerJobsScreen from "../requests/OwnerJobsScreen";
import OwnerMessagesHomeScreen from "../chat/OwnerMessagesHomeScreen";
import OwnerProfileHomeScreen from "../profile/OwnerProfileHomeScreen";
import OwnerStartOnboardingScreen from "../onboarding/OwnerStartOnboardingScreen";
import OwnerNeedsOnboardingScreen from "../onboarding/OwnerNeedsOnboardingScreen";
import OwnerReadyOnboardingScreen from "../onboarding/OwnerReadyOnboardingScreen";
import { getOwnerOnboardingState, isOwnerOnboardingComplete } from "../../../services/profile/ownerOnboardingService";

const Tab = createBottomTabNavigator();
const RequestStack = createNativeStackNavigator();

/**
 * ✅ VIGTIGT: Ingen hardcoded hvid baggrund.
 * Ellers får du et "hvidt topfelt" i notch/statusbar-området
 * på screens der selv har farvet baggrund.
 */
const withSafeArea =
  (Comp) =>
  (props) =>
    (
      <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top", "bottom"]}>
        <Comp {...props} />
      </SafeAreaView>
    );

const NewRequestSA = withSafeArea(NewRequestScreen);
const OwnerJobsSA = withSafeArea(OwnerJobsScreen);

// 👇 MessagesHomeScreen wrapper typisk selv SafeAreaView, så lad den være uden wrapper
const ProfileHomeSA = withSafeArea(OwnerProfileHomeScreen);

function NewRequestStack({ initialRouteName }) {
  return (
    <RequestStack.Navigator initialRouteName={initialRouteName}>
      <RequestStack.Screen
        name="OwnerOnboardingStart"
        component={OwnerStartOnboardingScreen}
        options={{ headerShown: false }}
      />
      <RequestStack.Screen
        name="OwnerOnboardingNeeds"
        component={OwnerNeedsOnboardingScreen}
        options={{ headerShown: false }}
      />
      <RequestStack.Screen
        name="OwnerOnboardingReady"
        component={OwnerReadyOnboardingScreen}
        options={{ headerShown: false }}
      />
      <RequestStack.Screen name="NewRequest" component={NewRequestSA} options={{ headerShown: false }} />
    </RequestStack.Navigator>
  );
}

export default function OwnerTabs() {
  const [booting, setBooting] = useState(true);
  const [initialRoute, setInitialRoute] = useState("NewRequest");

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (!data?.session?.user?.id) {
          if (alive) {
            setInitialRoute("NewRequest");
            setBooting(false);
          }
          return;
        }

        const state = await getOwnerOnboardingState().catch(() => ({}));
        const ready = isOwnerOnboardingComplete(state);
        if (!alive) return;

        setInitialRoute(ready ? "NewRequest" : "OwnerOnboardingStart");
      } catch {
        if (!alive) return;
        setInitialRoute("NewRequest");
      } finally {
        if (alive) setBooting(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const baseTabBarStyle = useMemo(
    () => ({
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,

      height: 74,
      paddingTop: 8,
      paddingBottom: 12,

      borderRadius: 0,
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,

      borderTopWidth: 1,
      borderTopColor: "#E7EDF3",

      backgroundColor: "#FFFFFF",

      shadowOpacity: 0,
      shadowRadius: 0,
      shadowOffset: { width: 0, height: 0 },
      elevation: 0,
    }),
    []
  );

  if (booting) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
        <Text style={{ marginTop: 8 }}>Indlæser…</Text>
      </View>
    );
  }

  return (
    <Tab.Navigator
      initialRouteName="NewRequest"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#0a84ff",
        tabBarInactiveTintColor: "#6c6666ff",
        tabBarLabelStyle: { fontSize: 11, marginTop: 2, fontWeight: "600" },
        tabBarItemStyle: { paddingVertical: 6 },
        tabBarStyle: baseTabBarStyle,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen
        name="NewRequest"
        options={({ route }) => {
          const focusedRoute = getFocusedRouteNameFromRoute(route) ?? initialRoute;
          const hideTab =
            focusedRoute === "OwnerOnboardingStart" ||
            focusedRoute === "OwnerOnboardingNeeds" ||
            focusedRoute === "OwnerOnboardingReady";

          return {
            title: "Ny opgave",
            tabBarLabel: "Ny",
            tabBarIcon: ({ focused, color, size }) => (
              <Ionicons name={focused ? "add-circle" : "add-circle-outline"} size={size} color={color} />
            ),
            tabBarStyle: hideTab ? { display: "none" } : baseTabBarStyle,
          };
        }}
      >
        {() => <NewRequestStack initialRouteName={initialRoute} />}
      </Tab.Screen>

      <Tab.Screen
        name="OwnerJobs"
        component={OwnerJobsSA}
        options={{
          title: "Mine opgaver",
          tabBarLabel: "Mine opgaver",
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons name={focused ? "briefcase" : "briefcase-outline"} size={size} color={color} />
          ),
        }}
      />

      <Tab.Screen
        name="OwnerMessages"
        component={OwnerMessagesHomeScreen}
        options={{
          title: "Beskeder",
          tabBarLabel: "Beskeder",
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? "chatbubble-ellipses" : "chatbubble-ellipses-outline"}
              size={size}
              color={color}
            />
          ),
        }}
      />

      <Tab.Screen
        name="ProfileHome"
        component={ProfileHomeSA}
        options={{
          title: "Min profil",
          tabBarLabel: "Profil",
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons name={focused ? "person-circle" : "person-circle-outline"} size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}
