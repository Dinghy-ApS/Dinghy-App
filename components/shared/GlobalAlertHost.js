// components/shared/GlobalAlertHost.js
// Monteres én gang i App.js og forbinder DinghyAlert-singletonens
// med den rigtige AppAlert-komponent.
//
// Brug i App.js:
//   import GlobalAlertHost from "./components/shared/GlobalAlertHost";
//   // Placer den inde i Provider-træet, uden for NavigationContainer er fint:
//   <GlobalAlertHost />
import { useEffect } from "react";
import useAppAlert from "../../hooks/useAppAlert";
import AppAlert from "./AppAlert";
import DinghyAlert from "../../services/DinghyAlert";

export default function GlobalAlertHost() {
  const { alertProps, showAlert, showConfirm, showCustom } = useAppAlert();

  useEffect(() => {
    DinghyAlert._register({ show: showAlert, confirm: showConfirm, custom: showCustom });
    return () => DinghyAlert._register(null);
  }, [showAlert, showConfirm, showCustom]);

  return <AppAlert {...alertProps} />;
}
