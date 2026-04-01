export const statusColors = {
  available: "#2e7d32",
  busy: "#ef6c00",
  in_class: "#1565c0",
  not_available: "#c62828",
  pending: "#ef6c00",
  accepted: "#2e7d32",
  rejected: "#c62828",
};

export const formatStatus = (value = "") =>
  String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

export const formatDisplayDate = (value) => {
  if (!value) return "Date not set";

  const parsedValue =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00`)
      : new Date(value);

  if (Number.isNaN(parsedValue.getTime())) return String(value);

  return parsedValue.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

export const formatDisplayDateTime = (value) => {
  if (!value) return "Time not scheduled";

  const parsedValue = new Date(value);
  if (Number.isNaN(parsedValue.getTime())) return String(value);

  return parsedValue.toLocaleString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const formatSlot = (slot) => {
  if (!slot?.date || !slot?.start_time || !slot?.end_time) return "No time slot added yet";

  const slotDate = formatDisplayDate(slot.date);
  const start = String(slot.start_time).slice(0, 5);
  const end = String(slot.end_time).slice(0, 5);
  return `${slotDate} • ${start} - ${end}`;
};
