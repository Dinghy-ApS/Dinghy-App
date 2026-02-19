// components/boatowners/chat/OwnerMessagesHomeScreen.js
import React from "react";
import MessagesHomeScreen from "../../shared/chat/MessagesHomeScreen";
import styles from "../../../styles/shared/chat/messagesHomeStyles";

export default function OwnerMessagesHomeScreen() {
  return (
    <MessagesHomeScreen
      styles={styles}
      headerTitle="Beskeder"
      centerHeaderTitle
      emptyTitle="Ingen samtaler endnu"
      emptySubtitle="Åbn en chat fra en opgave for at starte en samtale."
      chatRouteName="Chat"
    />
  );
}
