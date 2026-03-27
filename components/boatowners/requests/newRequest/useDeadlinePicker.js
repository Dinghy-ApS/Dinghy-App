import { useCallback, useMemo } from "react";
import { Platform } from "react-native";

import DinghyAlert from "../../../../services/DinghyAlert";
import {
  useDraftStore,
  usePatchNewRequestDraft,
} from "../../../../stores/useDraftStore";

export function startOfDay(value) {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

export function isPastDay(value) {
  return startOfDay(value).getTime() < startOfDay(new Date()).getTime();
}

export default function useDeadlinePicker() {
  const selectedOption = useDraftStore((state) => state.newRequest.selectedOption);
  const date = useDraftStore((state) => state.newRequest.date);
  const showDatePicker = useDraftStore((state) => state.newRequest.showDatePicker);
  const patchNewRequestDraft = usePatchNewRequestDraft();

  const setSelectedOption = useCallback(
    (nextValue) => {
      patchNewRequestDraft({
        selectedOption: String(nextValue || "Fleksibel"),
      });
    },
    [patchNewRequestDraft]
  );

  const setDate = useCallback(
    (nextValue) => {
      patchNewRequestDraft({
        date: startOfDay(nextValue || new Date()),
      });
    },
    [patchNewRequestDraft]
  );

  const setShowDatePicker = useCallback(
    (nextValue) => {
      patchNewRequestDraft((draft) => ({
        showDatePicker:
          typeof nextValue === "function"
            ? !!nextValue(draft.showDatePicker)
            : !!nextValue,
      }));
    },
    [patchNewRequestDraft]
  );

  const todayStartTs = startOfDay(new Date()).getTime();
  const minDate = useMemo(() => new Date(todayStartTs), [todayStartTs]);
  const formattedDateLong = useMemo(
    () =>
      date.toLocaleDateString("da-DK", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [date]
  );

  const onChangeDate = useCallback((event, selectedDate) => {
    if (Platform.OS !== "ios") setShowDatePicker(false);
    if (!selectedDate) return;

    const next = startOfDay(selectedDate);
    const today = startOfDay(new Date());

    if (next.getTime() < today.getTime()) {
      setDate(today);
      DinghyAlert.show(
        "Ugyldig dato",
        "Du kan ikke vælge en dato der er gået. Vælg i dag eller en fremtidig dato.",
        { type: "warning" }
      );
      return;
    }

    setDate(next);
  }, []);

  const resetToDefaults = useCallback(() => {
    setSelectedOption("Fleksibel");
    setDate(startOfDay(new Date()));
    setShowDatePicker(false);
  }, []);

  return {
    selectedOption,
    setSelectedOption,
    date,
    setDate,
    showDatePicker,
    setShowDatePicker,
    minDate,
    formattedDateLong,
    onChangeDate,
    resetToDefaults,
  };
}
