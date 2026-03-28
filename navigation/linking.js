// navigation/linking.js
import * as Linking from "expo-linking";

export const linking = {
  prefixes: [Linking.createURL("/"), "dinghy://", "harborhub://", "https://www.dinghy.dk"],
  config: {
    screens: {
      NewPassword:    "auth/reset",
      AuthOTP:  "auth/otp",
    },
  },
};
