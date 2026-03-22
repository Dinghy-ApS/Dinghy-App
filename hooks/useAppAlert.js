// hooks/useAppAlert.js
import { useCallback, useState } from "react";

/**
 * useAppAlert — manages AppAlert state.
 *
 * Usage:
 *   const { alertProps, showAlert, showConfirm } = useAppAlert();
 *
 *   // Simple info/error alert (one button):
 *   showAlert("Fejl", "Noget gik galt.", { type: "danger" });
 *
 *   // Confirm dialog (two buttons):
 *   showConfirm("Slet opgave?", "Dette kan ikke fortrydes.", {
 *     type: "danger",
 *     confirmLabel: "Slet",
 *     onConfirm: () => deleteJob(),
 *   });
 *
 *   // In JSX:
 *   <AppAlert {...alertProps} />
 */
export default function useAppAlert() {
  const [config, setConfig] = useState(null);

  const dismiss = useCallback(() => setConfig(null), []);

  /**
   * Simple single-button alert.
   * @param {string} title
   * @param {string} message
   * @param {{ type?, label?, onPress? }} options
   */
  const showAlert = useCallback((title, message, options = {}) => {
    const { type = "info", label = "OK", onPress } = options;
    setConfig({
      type,
      title,
      message,
      dismissable: true,
      actions: [
        {
          label,
          style: "primary",
          onPress: () => { onPress?.(); dismiss(); },
        },
      ],
    });
  }, [dismiss]);

  /**
   * Two-button confirmation dialog.
   * @param {string} title
   * @param {string} message
   * @param {{ type?, confirmLabel?, cancelLabel?, onConfirm, danger? }} options
   */
  const showConfirm = useCallback((title, message, options = {}) => {
    const {
      type,
      confirmLabel = "Bekræft",
      cancelLabel = "Fortryd",
      onConfirm,
      danger = false,
    } = options;

    const resolvedType = type || (danger ? "danger" : "confirm");

    setConfig({
      type: resolvedType,
      title,
      message,
      dismissable: true,
      actions: [
        {
          label: cancelLabel,
          style: "cancel",
          onPress: dismiss,
        },
        {
          label: confirmLabel,
          style: danger ? "destructive" : "primary",
          onPress: () => { onConfirm?.(); dismiss(); },
        },
      ],
    });
  }, [dismiss]);

  /**
   * Fuld brugerdefineret konfiguration – direkte adgang til AppAlert-props.
   * @param {{ type?, title?, message?, actions?, dismissable? }} config
   */
  const showCustom = useCallback((config) => {
    setConfig({
      dismissable: true,
      ...config,
      actions: (config.actions || []).map((a) => ({
        ...a,
        onPress: () => { a.onPress?.(); dismiss(); },
      })),
    });
  }, [dismiss]);

  const alertProps = config
    ? { ...config, visible: true, onDismiss: dismiss }
    : { visible: false, title: "", message: "", actions: [] };

  return { alertProps, showAlert, showConfirm, showCustom, dismissAlert: dismiss };
}
