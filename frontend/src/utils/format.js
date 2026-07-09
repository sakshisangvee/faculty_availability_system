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

  let date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string") {
    if (value.includes("T") || value.includes("Z")) {
      date = new Date(value);
    } else {
      const parts = value.split("-");
      if (parts.length === 3) {
        date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
      } else {
        date = new Date(value);
      }
    }
  } else {
    date = new Date(value);
  }

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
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
