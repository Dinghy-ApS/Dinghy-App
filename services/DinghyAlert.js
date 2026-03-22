// services/DinghyAlert.js
// Global Dinghy-branded alert service.
// Bruges i stedet for React Natives native Alert.alert() i alle skærme.
//
// OPSÆTNING: Sørg for at <GlobalAlertHost /> er monteret i App.js (én gang).
//
// BRUG:
//   import DinghyAlert from "../../services/DinghyAlert";
//
//   // Enkelt besked
//   DinghyAlert.show("Fejl", "Noget gik galt.", { type: "danger" });
//
//   // Bekræftelse
//   DinghyAlert.confirm("Slet opgave?", "Dette kan ikke fortrydes.", {
//     danger: true,
//     confirmLabel: "Slet",
//     onConfirm: () => deleteJob(),
//   });
//
//   // Brugerdefinerede knapper (fx kamera/galleri-valg)
//   DinghyAlert.custom({
//     type: "info",
//     title: "Vælg kilde",
//     actions: [
//       { label: "Tag billede", style: "primary", onPress: () => openCamera() },
//       { label: "Vælg fra galleri", style: "primary", onPress: () => openGallery() },
//       { label: "Annuller", style: "cancel" },
//     ],
//   });

let _handler = null;

const DinghyAlert = {
  /** @internal – registreres automatisk af GlobalAlertHost */
  _register(handler) {
    _handler = handler;
  },

  /**
   * Enkelt-knap alert.
   * @param {string} title
   * @param {string} message
   * @param {{ type?: "info"|"success"|"warning"|"danger"|"confirm", label?: string, onPress?: () => void }} options
   */
  show(title, message, options = {}) {
    _handler?.show(title, message, options);
  },

  /**
   * To-knap bekræftelse.
   * @param {string} title
   * @param {string} message
   * @param {{ type?: string, confirmLabel?: string, cancelLabel?: string, onConfirm?: () => void, danger?: boolean }} options
   */
  confirm(title, message, options = {}) {
    _handler?.confirm(title, message, options);
  },

  /**
   * Fri konfiguration – fuld kontrol over knapper/type.
   * @param {{ type?: string, title?: string, message?: string, actions?: Array, dismissable?: boolean }} config
   */
  custom(config) {
    _handler?.custom(config);
  },
};

export default DinghyAlert;
