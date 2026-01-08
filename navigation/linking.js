// navigation/linking.js
import * as Linking from "expo-linking";

export const linking = {
  prefixes: [Linking.createURL("/"), "harborhub://"],
  config: {
    screens: {
      // Deep link: harborhub://auth/reset
      NewPassword: "auth/reset",

      // Deep link: harborhub://auth/callback
      AuthCallback: "auth/callback",
    },
  },
};