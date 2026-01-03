// components/mechanics/ProviderTabs.js
import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/* Firestore til badge (ulæste notifikationer) */
import { auth, db } from "../../firebase";
import { collection, onSnapshot, query, where } from "firebase/firestore";

// Skærme
import StartTakingJobs from "./StartTakingJobs";
import JobsFeedScreen from "./JobsFeedScreen";
import AssignedJobsScreen from "./AssignedJobsScreen";
import ProviderProfileScreen from "./ProviderProfileScreen";

const Tab = createBottomTabNavigator();

const COLORS = {
  bg: "#FFFFFF",
  border: "#E5E7EB",
  shadow: "rgba(0,0,0,0.12)",
  icon: "#111827",
  labelActive: "#0A84FF",
  labelInactive: "#9CA3AF",
};

function BellButton({ navigation }) {
  const uid = auth.currentUser?.uid;
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!uid) return;
    const qRef = query(
      collection(db, "users", uid, "notifications"),
      where("read", "==", false)
    );
    const unsub = onSnapshot(
      qRef,
      (snap) => setUnread(snap?.size || 0),
      () => setUnread(0)
    );
    return () => unsub?.();
  }, [uid]);

  return (
    <TouchableOpacity
      onPress={() => navigation.navigate("Notifications")}
      style={{ paddingRight: 12, paddingLeft: 8 }}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <View>
        <Ionicons name="notifications-outline" size={22} color={COLORS.icon} />
        {unread > 0 && (
          <View
            style={{
              position: "absolute",
              top: -2,
              right: -2,
              minWidth: 16,
              height: 16,
              borderRadius: 8,
              backgroundColor: "#EF4444",
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 4,
              borderWidth: 2,
              borderColor: "#fff",
            }}
          >
            <Text style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
              {unread > 9 ? "9+" : String(unread)}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

export default function ProviderTabs() {
  const insets = useSafeAreaInsets();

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

  const renderIcon = (name) => ({ size }) => (
    <Ionicons name={name} size={size} color={COLORS.icon} />
  );

  return (
    <Tab.Navigator
      // ← GØR “Bliv udbyder” til første skærm
      initialRouteName="StartTakingJobs"
      sceneContainerStyle={{ paddingBottom: (insets.bottom || 0) + 65 }}
      // Ingen fast headerTitle — hver screen bruger sin egen "title"
      screenOptions={{
        headerTitleAlign: "center",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          position: "absolute",
          left: 16,
          right: 16,
          bottom: (insets.bottom || 0) - 12,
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
        },
        tabBarItemStyle: { paddingVertical: 4 },
        tabBarIconStyle: { marginTop: 2 },
        tabBarAllowFontScaling: false,
      }}
    >
      {/* Rækkefølge: Bliv udbyder → Find job → Mine opgaver → Min profil */}
      <Tab.Screen
        name="StartTakingJobs"
        component={StartTakingJobs}
        options={{
          title: "Bliv udbyder",
          tabBarLabel: makeLabel("Bliv udbyder"),
          tabBarIcon: renderIcon("construct-outline"),
        }}
      />
      <Tab.Screen
        name="JobsFeed"
        component={JobsFeedScreen}
        options={{
          title: "Find job",
          tabBarLabel: makeLabel("Find job"),
          tabBarIcon: renderIcon("list-outline"),
        }}
      />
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
        name="ProviderProfile"
        component={ProviderProfileScreen}
        options={({ navigation }) => ({
          title: "Min profil",
          tabBarLabel: makeLabel("Min profil"),
          tabBarIcon: renderIcon("person-outline"),
          // ← Bell i headeren på profilsiden
          headerRight: () => <BellButton navigation={navigation} />,
        })}
      />
    </Tab.Navigator>
  );
}