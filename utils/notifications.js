// /utils/notifications.js
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { Platform, Alert } from "react-native";
import { navigate } from "../navigation/navRef";

/**
 * Foreground-visning: standard alert + lyd
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Android: sørg for en “default” channel med høj importance */
export async function ensureAndroidChannel() {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      sound: "default",
      lightColor: "#FF231F7C",
    });
  }
}

/** Permission-flow (iOS/Android 13+) */
export async function askNotificationPermission() {
  if (!Device.isDevice) return false;
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

/**
 * Lokal test – hjælper til at bekræfte at alt virker.
 * scheduleLocalTest("XYZ123") -> sender en notifikation efter 2 sekunder,
 * som ved tap åbner RequestBids for jobId=XYZ123.
 */
export async function scheduleLocalTest(jobId) {
  const ok = await askNotificationPermission();
  if (!ok)
    return Alert.alert("Tilladelse påkrævet", "Giv appen lov til notifikationer.");
  await ensureAndroidChannel();

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "HarborHub",
      body: "Det her er en lokal testnotifikation 🚀",
      data: { screen: "RequestBids", jobId },
    },
    trigger: { seconds: 2 },
  });

  Alert.alert("Planlagt", "Notifikationen kommer om ~2 sek.");
}

/**
 * Tap-listener: Navigér ud fra payload (data.screen + data.*)
 * Håndterer både:
 *  - app i forgrund/baggrund (response-listener)
 *  - “kold start” (getLastNotificationResponseAsync)
 */
export function attachNotificationTapListener() {
  const handler = (resp) => {
    const data = resp?.notification?.request?.content?.data || {};
    const screen = data?.screen;
    if (!screen) return;

    // Hvis RequestBids kræver jobId, men det mangler: fallback
    if (screen === "RequestBids" && !data?.jobId) {
      navigate("Requests");
      return;
    }

    navigate(screen, data);
  };

  // Tap mens appen kører
  const sub = Notifications.addNotificationResponseReceivedListener(handler);

  // Tap fra kold start
  (async () => {
    const last = await Notifications.getLastNotificationResponseAsync();
    if (last) handler(last);
  })();

  return () => sub.remove();
}