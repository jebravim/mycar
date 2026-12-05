export type OilVehicle = {
  mileage: number;
  engine: string;
  fuel: string;
  oilViscosity: string;
  oilSpec: string;
  oilCapacity: number | string | null;
  oilChangeKm: number;
  oilChangeMonths: number;
  lastOilChangeDate: string;
  lastOilChangeMileage: number | null;
  notificationDaysBefore: number;
};

export type OilRecommendation = {
  complete: boolean;
  due: "overdue" | "soon" | "ok" | "unknown";
  dueDate: string;
  dueMileage: number | null;
  daysRemaining: number | null;
  kmRemaining: number | null;
  label: string;
  details: string[];
  missing: string[];
};

const dayMs = 86_400_000;

function localDate(value: string) {
  return value ? new Date(`${value.slice(0, 10)}T12:00:00`) : null;
}

export function addMonths(value: string, months: number) {
  const date = localDate(value);
  if (!date || !months) return "";
  const originalDay = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(originalDay, lastDay));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function getOilRecommendation(vehicle: OilVehicle, now = new Date()): OilRecommendation {
  const missing: string[] = [];
  if (!vehicle.engine) missing.push("motorização");
  if (!vehicle.oilViscosity) missing.push("viscosidade SAE");
  if (!vehicle.oilSpec) missing.push("norma do óleo");
  if (!Number(vehicle.oilCapacity)) missing.push("capacidade com filtro");

  const dueDate = addMonths(vehicle.lastOilChangeDate, Number(vehicle.oilChangeMonths));
  const lastMileage = Number(vehicle.lastOilChangeMileage);
  const hasLastMileage = vehicle.lastOilChangeMileage != null && (lastMileage > 0 || Boolean(vehicle.lastOilChangeDate));
  const dueMileage = hasLastMileage && Number(vehicle.oilChangeKm)
    ? lastMileage + Number(vehicle.oilChangeKm)
    : null;
  const deadline = localDate(dueDate);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const daysRemaining = deadline ? Math.ceil((deadline.getTime() - today.getTime()) / dayMs) : null;
  const kmRemaining = dueMileage === null ? null : dueMileage - Number(vehicle.mileage || 0);
  const noticeDays = Number(vehicle.notificationDaysBefore || 7);

  let due: OilRecommendation["due"] = "unknown";
  if ((daysRemaining !== null && daysRemaining < 0) || (kmRemaining !== null && kmRemaining <= 0)) due = "overdue";
  else if ((daysRemaining !== null && daysRemaining <= noticeDays) || (kmRemaining !== null && kmRemaining <= 500)) due = "soon";
  else if (daysRemaining !== null || kmRemaining !== null) due = "ok";

  const details = [
    vehicle.oilViscosity ? `SAE ${vehicle.oilViscosity.toUpperCase().replace(/^SAE\s+/i, "")}` : "",
    vehicle.oilSpec ? vehicle.oilSpec : "",
    Number(vehicle.oilCapacity) ? `${Number(vehicle.oilCapacity).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} L com filtro` : "",
  ].filter(Boolean);

  return {
    complete: missing.length === 0,
    due,
    dueDate,
    dueMileage,
    daysRemaining,
    kmRemaining,
    label: details[0] || "Especificação pendente",
    details,
    missing,
  };
}
