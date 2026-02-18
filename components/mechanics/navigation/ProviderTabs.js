// components/mechanics/navigation/ProviderTabs.js
import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { ActivityIndicator, View, Text } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SafeAreaView } from "react-native-safe-area-context";
import { getFocusedRouteNameFromRoute } from "@react-navigation/native";

import { supabase } from "../../../supabase";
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
  icon: "#111827",
  labelActive: "#0A84FF",
  labelInactive: "#6c6666ff",
};

function isProfileReady(p) {
  const hasGeo = !!(p?.geo?.lat && p?.geo?.lng);
  const hasServices = Array.isArray(p?.services) && p.services.length > 0;
  return hasGeo && hasServices;
}

/**
 * ✅ VIGTIGT: Ingen hardcoded hvid baggrund her.
 * Ellers får du "hvidt topfelt" i notch/statusbar-området på screens med farvet baggrund.
 */
const withSafeArea =
  (Comp) =>
  (props) =>
    (
      <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top", "bottom"]}>
        <Comp {...props} />
      </SafeAreaView>
    );

function JobsFeedStack({ initialRouteName }) {
  return (
    <JobsStack.Navigator
      initialRouteName={initialRouteName}
      screenOptions={{
        headerBackTitleVisible: false,
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <JobsStack.Screen name="StartTakingJobs" component={StartTakingJobs} options={{ headerShown: false }} />
      <JobsStack.Screen name="JobsFeed" component={JobsFeedScreen} options={{ headerShown: false }} />
      <JobsStack.Screen name="ProviderFilters" component={ProviderFiltersHomeScreen} options={{ title: "Filtre" }} />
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
    <MsgStack.Navigator
      screenOptions={{
        headerBackTitleVisible: false,
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <MsgStack.Screen name="MessagesHome" component={ProviderMessagesHomeScreen} options={{ headerShown: false }} />
      <MsgStack.Screen name="Chat" component={ChatScreen} options={{ title: "Chat" }} />
    </MsgStack.Navigator>
  );
}

export default function ProviderTabs({ user }) {
  const [uid, setUid] = useState(user?.id ?? null);
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState(null);

  const uidRef = useRef(uid);
  useEffect(() => {
    uidRef.current = uid;
  }, [uid]);

  const loadProfile = useCallback(async (id) => {
    const p = await getProviderProfile(id).catch(() => ({}));
    return p || {};
  }, []);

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

  useEffect(() => {
    let alive = true;

    const bootstrap = async () => {
      try {
        setBooting(true);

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
      const prevId = uidRef.current;
      const idChanged = nextId !== prevId;

      if (alive) setUid(nextId);

      if (!idChanged) return;
      if (!alive) return;

      setBooting(true);
      try {
        if (!nextId) {
          setProfile(null);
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

  const baseTabBarStyle = {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 74,
    paddingTop: 8,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: "#E7EDF3",
    backgroundColor: "#FFFFFF",
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  };

  const makeLabel = (text) => ({ focused }) => (
    <Text
      style={{
        fontSize: 11,
        marginTop: 2,
        fontWeight: "600",
        color: focused ? COLORS.labelActive : COLORS.labelInactive,
      }}
      numberOfLines={1}
    >
      {text}
    </Text>
  );

  const renderIcon = (name) => ({ size, focused }) => (
    <Ionicons name={name} size={size} color={focused ? COLORS.labelActive : COLORS.icon} />
  );

  return (
    <Tab.Navigator
      initialRouteName="JobsFeedTab"
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: "#0a84ff",
        tabBarInactiveTintColor: "#6c6666ff",
        tabBarLabelStyle: { fontSize: 11, marginTop: 2, fontWeight: "600" },
        tabBarItemStyle: { paddingVertical: 6 },
        tabBarStyle: baseTabBarStyle,
      }}
    >
      <Tab.Screen
        name="JobsFeedTab"
        options={({ route }) => {
          const focusedRoute = getFocusedRouteNameFromRoute(route) ?? initialJobsRoute;
          const hideTab = focusedRoute === "StartTakingJobs";

          return {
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
        component={withSafeArea(AssignedJobsScreen)}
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
        component={withSafeArea(ProviderProfileScreen)}
        options={{
          title: "Profil",
          tabBarLabel: makeLabel("Profil"),
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? "person-circle" : "person-circle-outline"}
              size={size}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}
