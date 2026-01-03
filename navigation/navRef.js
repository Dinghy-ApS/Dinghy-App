// /navigation/navRef.js
import * as React from "react";

/**
 * Global navigation ref + helper.
 * Bruges bl.a. af notifikations-tap (når man trykker på en push/lokal notifikation)
 * til at kunne navigere UDEN for en React-komponent.
 */

export const navigationRef = React.createRef();

export function navigate(name, params) {
  navigationRef.current?.navigate(name, params);
}