// navigation/linking.js
import * as Linking from "expo-linking";

export const linking = {
  prefixes: [Linking.createURL("/"), "dinghy://", "https://dinghy.dk", "https://www.dinghy.dk"],
  config: {
    screens: {
      NewPassword:    "auth/reset",
      AuthOTP:  "auth/otp",
    },
  },
};
