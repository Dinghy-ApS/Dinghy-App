// components/mechanics/requests/FinishJobScreen.js
import React, { useEffect } from "react";
import { useNavigation, useRoute } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { FinishJobProvider } from "./finishJob/FinishJobContext";
import FinishJobOverviewScreen from "./finishJob/FinishJobOverviewScreen";
import FinishJobNotesScreen from "./finishJob/FinishJobNotesScreen";
import FinishJobMaterialsScreen from "./finishJob/FinishJobMaterialsScreen";
import FinishJobMediaScreen from "./finishJob/FinishJobMediaScreen";
import FinishJobPlanScreen from "./finishJob/FinishJobPlanScreen";
import { View, Text } from "react-native";

const Stack = createNativeStackNavigator();

function FinishJobMediaViewerLazy(props) {
  try {
    const Comp = require("./finishJob/FinishJobMediaViewerScreen").default;
    return <Comp {...props} />;
  } catch {
    return (
      <View style={{ flex: 1, backgroundColor: "#000", justifyContent: "center", alignItems: "center", padding: 20 }}>
        <Text style={{ color: "#fff", textAlign: "center" }}>
          Video-viewer er ikke tilgængelig i denne build.
        </Text>
      </View>
    );
  }
}

export default function FinishJobScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const jobId = route?.params?.jobId;

  useEffect(() => {
    // Vi bruger custom headers i flowet
    navigation.setOptions?.({ headerShown: false });
  }, [navigation]);

  return (
    <FinishJobProvider jobId={jobId}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="FinishJobOverview" component={FinishJobOverviewScreen} />
        <Stack.Screen name="FinishJobNotes" component={FinishJobNotesScreen} />
        <Stack.Screen name="FinishJobMaterials" component={FinishJobMaterialsScreen} />
        <Stack.Screen name="FinishJobMedia" component={FinishJobMediaScreen} />
        <Stack.Screen name="FinishJobPlan" component={FinishJobPlanScreen} />
        <Stack.Screen
          name="FinishJobMediaViewer"
          component={FinishJobMediaViewerLazy}
          options={{
            presentation: "fullScreenModal",
            animation: "fade",
          }}
        />
      </Stack.Navigator>
    </FinishJobProvider>
  );
}
