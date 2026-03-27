import { useCallback, useMemo, useState } from "react";
import { Platform } from "react-native";

import DinghyAlert from "../../../../services/DinghyAlert";

export function startOfDay(value) {
  const next = new Date(value);
  next.setHours(0, 0, 0, 0);
  return next;
}

export function isPastDay(value) {
  return startOfDay(value).getTime() < startOfDay(new Date()).getTime();
}

export default function useDeadlinePicker() {
  const [selectedOption, setSelectedOption] = useState("Fleksibel");
  const [date, setDate] = useState(() => startOfDay(new Date()));
  const [showDatePicker, setShowDatePicker] = useState(false);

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
