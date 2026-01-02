// components/mechanics/navigation/ProviderTabs.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { ActivityIndicator, View, Text } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";

import { supabase } from "../../../supabase"; // <- roden: supabase.js
import { getProviderProfile } from "../../../services/providersService";

// Requests
import JobsFeedScreen from "../requests/requestsfeed/JobsFeedScreen";
import AssignedJobsScreen from "../requests/AssignedJobsScreen";
import StartTakingJobs from "../requests/StartTakingJobs";

import ProviderFiltersHomeScreen from "../requests/requestsfeed/ProviderFiltersHomeScreen";
import ProviderLocationRadiusScreen from "../requests/requestsfeed/ProviderLocationRadiusScreen";
import ProviderJobTypesScreen from "../requests/requestsfeed/ProviderJobTypesScreen";

// Chat
import ProviderMessagesHomeScreen from "../chat/ProviderMessagesHomeScreen";
import ChatScreen from "../../shared/chat/ChatScreen";

// Profile
import ProviderProfileScreen from "../profile/ProviderProfileScreen";

const Tab = createBottomTabNavigator();
const JobsStack = createNativeStackNavigator();
const MsgStack = createNativeStackNavigator();

const COLORS = {
  bg: "#FFFFFF",
  border: "#E5E7EB",
  shadow: "rgba(0,0,0,0.12)",
  icon: "#111827",
  labelActive: "#0A84FF",
  labelInactive: "#9CA3AF",
};

function isProfileReady(p) {
  const hasGeo = !!(p?.geo?.lat && p?.geo?.lng);
  const hasServices = Array.isArray(p?.services) && p.services.length > 0;
  return hasGeo && hasServices;
}

function JobsFeedStack({ initialRouteName }) {
  return (
    <JobsStack.Navigator initialRouteName={initialRouteName}>
      <JobsStack.Screen
        name="StartTakingJobs"
        component={StartTakingJobs}
        options={{ headerShown: false }}
      />
      <JobsStack.Screen
        name="JobsFeed"
        component={JobsFeedScreen}
        options={{ headerShown: false }}
      />
      <JobsStack.Screen
        name="ProviderFilters"
        component={ProviderFiltersHomeScreen}
        options={{ title: "Filtre" }}
      />
      <JobsStack.Screen
        name="ProviderLocationRadius"
        component={ProviderLocationRadiusScreen}
        options={{ title: "Sted & radius" }}
      />
      <JobsStack.Screen
        name="ProviderJobTypes"
        component={ProviderJobTypesScreen}
        options={{ title: "Typer af opgaver" }}
      />
    </JobsStack.Navigator>
  );
}

function ProviderMessagesStack() {
  return (
    <MsgStack.Navigator>
      <MsgStack.Screen
        name="MessagesHome"
        component={ProviderMessagesHomeScreen}
        options={{ title: "Beskeder" }}
      />
      <MsgStack.Screen name="Chat" component={ChatScreen} options={{ title: "Chat" }} />
    </MsgStack.Navigator>
  );
}

/**
 * ProviderTabs:
 * - tager gerne `user` prop fra App.js (Supabase user)
 * - fallback: henter selv current user via supabase.auth.getUser()
 */
export default function ProviderTabs({ user }) {
  const insets = useSafeAreaInsets();

  const [uid, setUid] = useState(user?.id ?? null);
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState(null);

  // Hent uid hvis den ikke kommer fra props
  useEffect(() => {
    let alive = true;

    (async () => {
      if (uid) return;

      try {
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        const nextId = data?.user?.id ?? null;
        if (alive) setUid(nextId);
      } catch (e) {
        console.warn("ProviderTabs: kunne ikke hente current user:", e?.message || e);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, [uid]);

  const loadProfile = useCallback(async (id) => {
    const p = await getProviderProfile(id).catch(() => ({}));
    return p || {};
  }, []);

  // Load provider profile + lyt på auth changes
  useEffect(() => {
    let alive = true;

    const bootstrap = async () => {
      try {
        if (uid) {
          const p = await loadProfile(uid);
          if (alive) setProfile(p);
        } else {
          if (alive) setProfile(null);
        }
      } catch (e) {
        console.warn("ProviderTabs: getProviderProfile fejlede:", e?.message || e);
        if (alive) setProfile({});
      } finally {
        if (alive) setBooting(false);
      }
    };

    bootstrap();

    const { data } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const nextId = session?.user?.id ?? null;

      if (alive) {
        setUid(nextId);
        setBooting(true);
      }

      try {
        if (!nextId) {
          if (alive) setProfile(null);
          return;
        }
        const p = await loadProfile(nextId);
        if (alive) setProfile(p);
      } catch {
        if (alive) setProfile({});
      } finally {
        if (alive) setBooting(false);
      }
    });

    return () => {
      alive = false;
      data?.subscription?.unsubscribe?.();
    };
  }, [uid, loadProfile]);

  const initialJobsRoute = useMemo(() => {
    return isProfileReady(profile) ? "JobsFeed" : "StartTakingJobs";
  }, [profile]);

  if (booting) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
        <Text style={{ marginTop: 8 }}>Indlæser…</Text>
      </View>
    );
  }

  const makeLabel = (text) => ({ focused }) => (
    <Text
      style={{
        fontSize: 12,
        fontWeight: focused ? "700" : "600",
        color: focused ? COLORS.labelActive : COLORS.labelInactive,
        marginTop: 2,
      }}
      numberOfLines={1}
    >
      {text}
    </Text>
  );

  const renderIcon = (name) => ({ size, focused }) => (
    <Ionicons name={name} size={size} color={focused ? COLORS.labelActive : COLORS.icon} />
  );

  const baseTabBarStyle = {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: Math.max((insets.bottom || 0) - 12, 6),
    height: 70,
    paddingTop: 8,
    paddingBottom: 10,
    borderRadius: 20,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 8,
  };

  return (
    <Tab.Navigator
      initialRouteName="JobsFeedTab"
      sceneContainerStyle={{ paddingBottom: (insets.bottom || 0) + 65 }}
      screenOptions={{
        headerTitleAlign: "center",
        tabBarHideOnKeyboard: true,
        tabBarStyle: baseTabBarStyle,
        tabBarItemStyle: { paddingVertical: 4 },
        tabBarIconStyle: { marginTop: 2 },
        tabBarAllowFontScaling: false,
      }}
    >
      <Tab.Screen
        name="JobsFeedTab"
        options={({ route }) => {
          const focusedRoute = getFocusedRouteNameFromRoute(route) ?? initialJobsRoute;
          const hideTab = focusedRoute === "StartTakingJobs";

          return {
            headerShown: false,
            title: "Find opgave",
            tabBarLabel: makeLabel("Find opgave"),
            tabBarIcon: renderIcon("search-outline"),
            tabBarStyle: hideTab ? { display: "none" } : baseTabBarStyle,
          };
        }}
      >
        {() => <JobsFeedStack initialRouteName={initialJobsRoute} />}
      </Tab.Screen>

      <Tab.Screen
        name="AssignedJobs"
        component={AssignedJobsScreen}
        options={{
          title: "Mine opgaver",
          tabBarLabel: makeLabel("Mine opgaver"),
          tabBarIcon: renderIcon("briefcase-outline"),
        }}
      />

      <Tab.Screen
        name="MessagesTab"
        component={ProviderMessagesStack}
        options={{
          headerShown: false,
          title: "Beskeder",
          tabBarLabel: makeLabel("Beskeder"),
          tabBarIcon: renderIcon("chatbubble-ellipses-outline"),
        }}
      />

      <Tab.Screen
        name="ProviderProfile"
        component={ProviderProfileScreen}
        options={{
          title: "Profil",
          tabBarLabel: makeLabel("Profil"),
          tabBarIcon: renderIcon("person-outline"),
        }}
      />
    </Tab.Navigator>
  );
}
