// navigation/linking.js
import * as Linking from "expo-linking";

export const linking = {
  prefixes: [Linking.createURL("/"), "harborhub://", "https://www.harborhub.me"],
  config: {
    screens: {
      NewPassword: "auth/reset",
    },
  },
};
