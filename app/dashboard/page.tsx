"use client";

import { ChangeEvent, type CSSProperties, FormEvent, type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccountSettings } from "@/app/account-settings";
import { LocalizedError } from "@/app/localized-error";
import { useErrorLanguage } from "@/app/use-error-language";
import { appErrorText } from "@/lib/app-errors";
import { authClient } from "@/lib/auth/client";
import { getOilRecommendation } from "@/lib/oil";
import { isEngineOilService, maintenanceDate } from "@/lib/maintenance-completion";
import { PushControls, removeDevicePush } from "@/app/push-controls";
import { MotulPicker, type MotulVehicleSelection } from "@/app/motul-picker";
import { Community } from "@/app/community";
import { MyCarMark } from "@/app/mycar-mark";
import { PublishingIdentitySwitch, usePublishingIdentity } from "@/app/community-identities";
import { GarageVisibilitySettings } from "@/app/garage-visibility";
import { ServicePartPicker, ServiceReceipts } from "@/app/service-details";
import { ThemeToggle } from "@/app/theme-toggle";
import { WorkshopSheetDialog } from "@/app/workshop-sheet";
import { DashboardFormDialog } from "./form-dialog";
import { ProjectDiary } from "@/app/project-diary";
import type { WorkshopSheet } from "@/lib/maintenance-history-pdf";
import { summarizeServiceCosts, type ServicePart, type ServiceReceipt } from "@/lib/maintenance-details";
import { communityVehicle, isCommunityId, type CommunityDiscussion, type CommunityQuestion } from "@/lib/community";
import { MOTUL_GUIDE_URL, oilLookupKey, type MotulOilLookup, type OilLookupResponse } from "@/lib/oil-lookup";
import { isCutoutPhoto, preparePhotoAsJpeg, prepareVehiclePhoto, removeVehicleBackground } from "@/lib/car-photo";
import { maxPartPhotoBytes } from "@/lib/uploaded-photo";
import { parsePartPrice, partPriceMessage, type ProductPreview } from "@/lib/part-price";
import { summarizeParts, type PartFilter, type PartInventory } from "@/lib/part-inventory";

type Vehicle = {
  nickname:string; plate:string; brand:string; model:string; year:number|string|null; mileage:number; photo:string;
  photoBackground: string | null;
  motulGuideId: string | null;
  engine:string; fuel:string; oilViscosity:string; oilSpec:string; oilCapacity:number|string|null;
  oilChangeKm:number; oilChangeMonths:number; lastOilChangeDate:string; lastOilChangeMileage:number|null;
  notificationDaysBefore:number;
};
type Maintenance = {
  id:string; title:string; date:string; mileage:number; category:string; cost:number; notes:string; done:boolean;
  completedDate?: string | null; completedMileage?: number | null; paidCost?: number | null; isOilChange?: boolean;
  linkedParts?: ServicePart[]; usedPartIds?: string[]; receipts?: ServiceReceipt[];
};
type ServiceCompletion = {
  item: Maintenance; completedDate: string; completedMileage: string; paidCost: string; isOilChange: boolean; usedPartIds: string[];
};
type Part = {
  id:string; name:string; url:string; price:number; store:string; image:string; notes:string; price_source:string;
  owned: boolean; price_recorded: boolean; manualPhotoVersion: string | null;
};
const serviceCostViews = [
  { id: "month", label: "Este mês", detail: "Gasto registrado neste mês" },
  { id: "paid", label: "Total gasto", detail: "Total pago em serviços concluídos" },
  { id: "estimated", label: "Previsão", detail: "Total estimado para serviços pendentes" },
] as const;
const partFilters = [
  { id: "all", label: "Todas", total: "Valor total da lista" },
  { id: "wanted", label: "Quero comprar", total: "Valor das peças a comprar" },
  { id: "owned", label: "Já tenho", total: "Valor das peças que você tem" },
] as const;
const partSummaryViews = [
  { id: "all", label: "Total", action: "Mostrar o total de peças" },
  { id: "owned", label: "Já tenho", action: "Mostrar as peças que já tenho" },
  { id: "wanted", label: "Faltam comprar", action: "Mostrar as peças que faltam comprar" },
] as const;
type DashboardData = { vehicle:Vehicle; maintenance:Maintenance[]; parts:Part[];
  account?: { verified: boolean; communityPreferencesKey: string } };
type CareAlert = {
  id:string; severity:"urgent"|"warning"; title:string; text:string; target:"manutencoes"|"garagem"; destination:string;
};
const dashboardTabs = [
  { id: "comunidade", icon: "☷", label: "Comunidade", desktop: "Comunidade" },
  { id: "pecas", icon: "◇", label: "Peças", desktop: "Peças salvas" },
  { id: "manutencoes", icon: "⌁", label: "Serviços", desktop: "Serviços" },
  { id: "garagem", icon: "▧", label: "Garagem", desktop: "Minha garagem" },
] as const;
type DashboardView = typeof dashboardTabs[number]["id"];
const defaultView = dashboardTabs[0].id;
const dashboardTitles: Record<DashboardView, string> = {
  manutencoes: "Seu plano de cuidados",
  pecas: "Sua lista de peças",
  garagem: "Minha garagem",
  comunidade: "Comunidade",
};
type OilLookupView = MotulOilLookup | { status: "loading" | "unsaved" | "incomplete"; message: string };
type PriceLookup = { kind: "checking" | "found" | "missing" | "blocked" | "error"; message: string };
const emptyPartForm = { name: "", url: "", price: "", store: "", image: "", notes: "", owned: false, priceSource: "manual", suggestedName: "", suggestedStore: "" };
const newMaintenanceForm = () => ({
  title: "", date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  mileage: "", cost: "", notes: "", partIds: [] as string[],
});
const photoBackgroundOptions = [
  { label: "Verde", value: null, swatch: "#578937" },
  { label: "Azul", value: "#2964a1", swatch: "#2964a1" },
  { label: "Grafite", value: "#353f4a", swatch: "#353f4a" },
  { label: "Vinho", value: "#873f58", swatch: "#873f58" },
];

const emptyData: DashboardData = { vehicle:{
  nickname:"",plate:"",brand:"",model:"",year:"",mileage:0,photo:"",photoBackground:null,motulGuideId:null,engine:"",fuel:"",
  oilViscosity:"",oilSpec:"",oilCapacity:"",oilChangeKm:10000,oilChangeMonths:12,
  lastOilChangeDate:"",lastOilChangeMileage:null,notificationDaysBefore:7,
}, maintenance:[], parts:[] };
const money = (value:number) => Number(value||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const hasPartPrice = (part: Part) => part.price_recorded || part.price > 0;
const manualPartPhoto = (part: Part | null) => part?.manualPhotoVersion
  ? `/api/parts/photo?id=${encodeURIComponent(part.id)}&v=${encodeURIComponent(part.manualPhotoVersion)}` : "";
const partPriceInput = (part: Part) => hasPartPrice(part) ? String(part.price).replace(".", ",") : "";
const number = (value:number) => Number(value||0).toLocaleString("pt-BR");
const dateLabel = (value:string) => new Date(`${value.slice(0,10)}T12:00:00`).toLocaleDateString("pt-BR",{day:"2-digit",month:"short"});
const savedVehicleForCommunity = (vehicle: Vehicle) => vehicle.brand?.trim() && vehicle.model?.trim() ? communityVehicle(vehicle) : null;

async function api(url:string, options?:RequestInit) {
  const response = await fetch(url,{...options,headers:{"content-type":"application/json",...(options?.headers||{})}});
  const body = await response.json().catch(()=>({}));
  if (response.status === 401) window.location.replace("/");
  if (!response.ok) throw new Error(body.error || "Não foi possível concluir a ação");
  return body;
}

function focusDashboardDestination(id: string) {
  const destination = document.getElementById(id);
  if (!destination) return;
  destination.focus({ preventScroll: true });
  if (id === "titulo-do-painel") window.scrollTo({ top: 0, behavior: "instant" });
  else destination.scrollIntoView({ block: id === "alertas-servicos" || id === "dados-veiculo" ? "start" : "center" });
}

function dashboardLocation(search: string, hash: string) {
  const params = new URLSearchParams(search);
  const requested = params.get("view");
  const tab = requested === "alertas" ? "manutencoes" : requested === "inicio" ? "garagem"
    : dashboardTabs.find(item => item.id === requested)?.id ?? defaultView;
  const service = params.get("service");
  const postId = params.get("post");
  const commentId = params.get("comment");
  const discussion = tab === "comunidade" && isCommunityId(postId)
    ? { postId, ...(isCommunityId(commentId) ? { commentId } : {}) } : null;
  const anchor = hash.slice(1);
  const destination = discussion ? "" : tab === "manutencoes" && isCommunityId(service) ? `servico-${service}`
    : tab === "manutencoes" && (requested === "alertas" || anchor === "alertas-servicos") ? "alertas-servicos"
    : tab === "garagem" && ["dados-oleo", "dados-veiculo", "quilometragem-veiculo"].includes(anchor) ? anchor : "titulo-do-painel";
  return { tab, discussion, destination };
}

function dashboardHref(tab: DashboardView, destination: string) {
  const params = new URLSearchParams({ view: tab });
  if (tab === "manutencoes" && destination.startsWith("servico-") && isCommunityId(destination.slice(8))) {
    params.set("service", destination.slice(8));
  }
  const anchor = ["alertas-servicos", "dados-oleo", "dados-veiculo", "quilometragem-veiculo"].includes(destination) ? `#${destination}` : "";
  return `/dashboard?${params}${anchor}`;
}

export default function DashboardPage() {
  const errorLanguage = useErrorLanguage();
  const [data,setData] = useState<DashboardData>(emptyData);
  const [view,setView] = useState<DashboardView>(defaultView);
  const currentView = useRef<DashboardView>(defaultView);
  const pendingDestination = useRef("");
  const tabScroll = useRef<Partial<Record<DashboardView, number>>>({});
  const [communityVisited, setCommunityVisited] = useState(false);
  const [communityQuestion, setCommunityQuestion] = useState<CommunityQuestion | null>(null);
  const [communityDiscussion, setCommunityDiscussion] = useState<CommunityDiscussion | null>(null);
  const [loading,setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const [createPageRequest, setCreatePageRequest] = useState(0);
  const [modal,setModal] = useState<"maintenance"|"part"|null>(null);
  const [completion, setCompletion] = useState<ServiceCompletion | null>(null);
  const [savingCompletion, setSavingCompletion] = useState(false);
  const [editingMaintenance, setEditingMaintenance] = useState<Maintenance | null>(null);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [formError, setFormError] = useState("");
  const [toast,setToast] = useState("");
  const [priceStatus, setPriceStatus] = useState<PriceLookup | null>(null);
  const [priceAttempt, setPriceAttempt] = useState(0);
  const [savingPart, setSavingPart] = useState(false);
  const [partPhoto, setPartPhoto] = useState<string | null>();
  const [partPhotoBusy, setPartPhotoBusy] = useState(false);
  const [partPhotoError, setPartPhotoError] = useState("");
  const partPhotoJob = useRef(0);
  const [editingPart, setEditingPart] = useState<Part | null>(null);
  const [partBusy, setPartBusy] = useState<string | null>(null);
  const [partsFilter, setPartsFilter] = useState<PartFilter>("all");
  const [serviceCostView, setServiceCostView] = useState<(typeof serviceCostViews)[number]["id"]>("month");
  const [priceEdit, setPriceEdit] = useState<{ id: string; value: string } | null>(null);
  const [priceError, setPriceError] = useState<{ id: string; message: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoStatus, setPhotoStatus] = useState("");
  const photoJob = useRef(0);
  const originalPhoto = useRef("");
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [workshopSheet, setWorkshopSheet] = useState<WorkshopSheet | null>(null);
  const [communityVehicleLabel, setCommunityVehicleLabel] = useState<string | null>(null);
  const [reminderSettingsOpen, setReminderSettingsOpen] = useState(false);
  const [savingReminderSettings, setSavingReminderSettings] = useState(false);
  const [savedOilKey, setSavedOilKey] = useState("");
  const [oilLookup, setOilLookup] = useState<{ key: string; result: OilLookupView } | null>(null);
  const [oilLookupAttempt, setOilLookupAttempt] = useState(0);
  const [maintenanceForm, setMaintenanceForm] = useState(newMaintenanceForm);
  const [partForm, setPartForm] = useState(emptyPartForm);
  const publishingIdentity = usePublishingIdentity(!loading && (view === "comunidade" || view === "garagem"), data.account?.communityPreferencesKey);

  async function reload() {
    try {
      const next = await api("/api/dashboard");
      const vehicle = { ...emptyData.vehicle, ...next.vehicle };
      setData({ ...next, vehicle });
      setCommunityVehicleLabel(savedVehicleForCommunity(vehicle));
      setSavedOilKey(oilLookupKey(vehicle));
    }
    catch (error) { notifyError(error instanceof Error ? error.message : "Falha ao carregar"); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ reload(); },[]);

  const switchView = useCallback((tab: DashboardView, destination: string) => {
    if (currentView.current === tab && document.getElementById("titulo-do-painel")) {
      if (destination) focusDashboardDestination(destination);
      return;
    }
    if (currentView.current !== tab) tabScroll.current[currentView.current] = window.scrollY;
    currentView.current = tab;
    pendingDestination.current = destination;
    setView(tab);
  }, []);

  useEffect(() => {
    const previousRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    function syncLocation() {
      if (location.pathname !== "/dashboard") return;
      const { tab, discussion, destination } = dashboardLocation(location.search, location.hash);
      if (tab === "comunidade") setCommunityDiscussion(discussion);
      switchView(tab, destination);
    }
    syncLocation();
    window.addEventListener("popstate", syncLocation);
    return () => {
      window.removeEventListener("popstate", syncLocation);
      history.scrollRestoration = previousRestoration;
    };
  }, [switchView]);

  useEffect(() => {
    if (!loading && view === "comunidade") setCommunityVisited(true);
  }, [view, loading]);

  useEffect(() => {
    if (loading || !pendingDestination.current) return;
    const destination = pendingDestination.current;
    pendingDestination.current = "";
    const rememberedScroll = tabScroll.current[view];
    if (destination === "titulo-do-painel" && rememberedScroll !== undefined) {
      document.getElementById(destination)?.focus({ preventScroll: true });
      window.scrollTo({ top: rememberedScroll, behavior: "instant" });
    } else {
      focusDashboardDestination(destination);
    }
  }, [view, loading]);

  function openView(tab: DashboardView, destination = "titulo-do-painel") {
    if (currentView.current !== tab) history.pushState(null, "", dashboardHref(tab, destination));
    switchView(tab, destination);
  }

  function askCommunity(source: CommunityQuestion["source"]) {
    setCommunityQuestion({ source });
    openView("comunidade", "comunidade-pergunta");
  }

  function notify(message:string) { setToast(message); window.setTimeout(()=>setToast(""),2600); }
  function notifyError(message: string) { notify(appErrorText(message, errorLanguage)); }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await removeDevicePush().catch(() => undefined);
      const { error } = await authClient.signOut();
      if (error) throw error;
      window.location.replace("/");
    } catch {
      setSigningOut(false);
      notifyError("Não foi possível sair da conta. Tente novamente.");
    }
  }

  const pending = useMemo(()=>data.maintenance.filter(item=>!item.done).sort((a,b)=>a.date.localeCompare(b.date)),[data.maintenance]);
  const thisMonth = maintenanceDate().slice(0, 7);
  const serviceCosts = useMemo(() => summarizeServiceCosts(data.maintenance, thisMonth), [data.maintenance, thisMonth]);
  const activeServiceCost = serviceCostViews.find(option => option.id === serviceCostView);
  const next = pending[0];
  const partsInventory = useMemo(() => summarizeParts(data.parts), [data.parts]);
  const partsForServices = useMemo(() => new Map(data.parts.map(part => [part.id, {
    id: part.id, name: part.name, price: part.price, owned: Boolean(part.owned), priceRecorded: hasPartPrice(part),
  }])), [data.parts]);
  const visibleParts = partsFilter === "all" ? data.parts : data.parts.filter(item => Boolean(item.owned) === (partsFilter === "owned"));
  const manualPhotoPreview = partPhoto === undefined ? manualPartPhoto(editingPart) : partPhoto;
  const partPhotoPreview = manualPhotoPreview || partForm.image;
  const carName = data.vehicle.nickname || [data.vehicle.brand,data.vehicle.model].filter(Boolean).join(" ") || "Seu carro merece cuidado.";
  const photoIsCutout = isCutoutPhoto(data.vehicle.photo);
  const photoBackground = data.vehicle.photoBackground;
  const photoStyle = photoIsCutout && photoBackground
    ? { "--vehicle-photo-color": photoBackground } as CSSProperties
    : undefined;
  const photoStageClass = "vehicle-photo-stage"
    + (photoIsCutout ? " vehicle-photo-cutout" : "")
    + (photoStyle ? " vehicle-photo-custom-background" : "");
  const currentOilKey = oilLookupKey(data.vehicle);
  const lookupView: OilLookupView = currentOilKey !== savedOilKey
    ? { status: "unsaved", message: "Salve os dados do carro para consultar o Guia Motul Brasil." }
    : oilLookup?.key === savedOilKey
      ? oilLookup.result
      : { status: "loading", message: "Consultando o Guia Motul Brasil…" };
  const motulOil = lookupView.status === "found" ? lookupView : null;
  const oil = useMemo(() => getOilRecommendation(data.vehicle), [data.vehicle]);
  const nextOilChange = [
    oil.dueDate && new Date(`${oil.dueDate}T12:00:00`).toLocaleDateString("pt-BR"),
    oil.dueMileage !== null && `${number(oil.dueMileage)} km`,
  ].filter(Boolean).join(" ou ");
  const mayPlanOil = Boolean(motulOil) || (oil.complete
    && ["uncovered", "unavailable", "incomplete"].includes(lookupView.status));

  useEffect(() => {
    if (!savedOilKey) return;
    const controller = new AbortController();
    api("/api/oil-recommendation?" + savedOilKey, { signal: controller.signal })
      .then((result: OilLookupResponse) => {
        if (!controller.signal.aborted) {
          setOilLookup({ key: savedOilKey, result: result.status === "incomplete" ? result : result.motul });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setOilLookup({ key: savedOilKey, result: {
            status: "unavailable", message: "A consulta à Motul está indisponível no momento.", url: MOTUL_GUIDE_URL,
          } });
        }
      });
    return () => controller.abort();
  }, [savedOilKey, oilLookupAttempt]);

  function retryOilLookup() {
    setOilLookup(null);
    setOilLookupAttempt(attempt => attempt + 1);
  }
  const alerts = useMemo<CareAlert[]>(()=>{
    const today = new Date(); today.setHours(12,0,0,0);
    const noticeDays = Number(data.vehicle.notificationDaysBefore || 7);
    const items: CareAlert[] = [];
    for (const item of pending) {
      const due = new Date(`${item.date.slice(0,10)}T12:00:00`);
      const days = Math.ceil((due.getTime()-today.getTime())/86400000);
      const kmLeft = item.mileage ? Number(item.mileage)-Number(data.vehicle.mileage||0) : null;
      const overdue = days<0 || (kmLeft!==null && kmLeft<=0);
      const soon = days<=noticeDays || (kmLeft!==null && kmLeft<=500);
      if(!overdue && !soon) continue;
      const timing = overdue
        ? (kmLeft!==null && kmLeft<=0 ? `Limite ultrapassado em ${number(Math.abs(kmLeft))} km.` : `Atrasada há ${Math.abs(days)} dia${Math.abs(days)===1?"":"s"}.`)
        : [days>=0?`Faltam ${days} dia${days===1?"":"s"}.`:"",kmLeft!==null&&kmLeft>0?`${number(kmLeft)} km restantes.`:""].filter(Boolean).join(" ");
      items.push({id:item.id,severity:overdue?"urgent":"warning",title:item.title,text:timing,target:"manutencoes",destination:`servico-${item.id}`});
    }
    if(oil.due==="overdue" || oil.due==="soon") {
      const overdue=oil.due==="overdue";
      const timing=[oil.daysRemaining!==null?`${overdue&&oil.daysRemaining<0?`${Math.abs(oil.daysRemaining)} dias de atraso`:`${oil.daysRemaining} dias restantes`}`:"",oil.kmRemaining!==null?`${oil.kmRemaining<=0?`${number(Math.abs(oil.kmRemaining))} km acima do limite`:`${number(oil.kmRemaining)} km restantes`}`:""].filter(Boolean).join(" • ");
      items.push({id:"oil-change",severity:overdue?"urgent":"warning",title:overdue?"Troca de óleo vencida":"Troca de óleo próxima",text:timing||"Confira o intervalo cadastrado.",target:"garagem",destination:"dados-oleo"});
    }
    return items.sort((a,b)=>a.severity===b.severity?0:a.severity==="urgent"?-1:1);
  },[pending,data.vehicle.mileage,data.vehicle.notificationDaysBefore,oil]);

  function planOilChange() {
    const fallback=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
    const notes = motulOil
      ? `Opções do Guia Motul Brasil para ${motulOil.vehicle}. ${motulOil.products.map(product => product.name).join(" / ")}. ${motulOil.url}`
      : `Dados cadastrados para a troca. ${oil.details.join(" • ")}.`;
    setFormError("");
    setEditingMaintenance(null);
    setMaintenanceForm({ ...newMaintenanceForm(), title: "Troca de óleo e filtro",
      date: oil.dueDate || fallback, mileage: oil.dueMileage ? String(oil.dueMileage) : "", notes });
    setModal("maintenance");
  }

  async function persistVehicle(vehicle: Vehicle) {
    await api("/api/vehicle", { method: "PUT", body: JSON.stringify(vehicle) });
    setCommunityVehicleLabel(savedVehicleForCommunity(vehicle));
    setSavedOilKey(oilLookupKey(vehicle));
  }

  async function saveReminderSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingReminderSettings) return;
    const days = Number(new FormData(event.currentTarget).get("days"));
    if (!Number.isInteger(days) || days < 1 || days > 90) return;
    setSavingReminderSettings(true);
    try {
      await persistVehicle({ ...data.vehicle, notificationDaysBefore: days });
      setData(current => ({ ...current, vehicle: { ...current.vehicle, notificationDaysBefore: days } }));
      notify("Preferência salva");
    } catch (error) {
      notifyError(error instanceof Error ? error.message : "Não foi possível salvar a preferência.");
    } finally {
      setSavingReminderSettings(false);
    }
  }

  async function saveVehicle(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingVehicle || photoBusy) return;
    setSavingVehicle(true);
    try {
      await persistVehicle(data.vehicle);
      originalPhoto.current = "";
      setPhotoStatus("");
      notify("Dados do carro salvos");
      if (currentOilKey !== savedOilKey) focusDashboardDestination("recomendacao-oleo");
    }
    catch(error){ notifyError(error instanceof Error ? error.message : "Falha ao salvar"); }
    finally { setSavingVehicle(false); }
  }
  function openMaintenanceForm(item: Maintenance | null = null) {
    setFormError("");
    setEditingMaintenance(item);
    setMaintenanceForm(item ? {
      title: item.title, date: item.date.slice(0, 10), mileage: item.mileage ? String(item.mileage) : "",
      cost: item.cost ? String(item.cost).replace(".", ",") : "", notes: item.notes,
      partIds: (item.linkedParts ?? []).map(part => part.id),
    } : newMaintenanceForm());
    setModal("maintenance");
  }

  function linkedPartsFor(item: Maintenance) {
    return (item.linkedParts ?? []).map(part => item.done ? part : partsForServices.get(part.id) ?? { ...part, owned: false });
  }

  function updateReceipts(id: string, update: (receipts: ServiceReceipt[]) => ServiceReceipt[]) {
    setData(current => ({ ...current, maintenance: current.maintenance.map(item =>
      item.id === id ? { ...item, receipts: update(item.receipts ?? []) } : item),
    }));
  }

  async function saveMaintenance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingMaintenance) return;
    const cost = maintenanceForm.cost.trim() ? parsePartPrice(maintenanceForm.cost, { allowZero: true }) : 0;
    if (cost === null) { setFormError("Informe um custo válido em reais."); return; }
    setFormError("");
    setSavingMaintenance(true);
    try {
      await api("/api/maintenance", { method: editingMaintenance ? "PATCH" : "POST", body: JSON.stringify({
        ...maintenanceForm, cost, ...(editingMaintenance ? { id: editingMaintenance.id, action: "edit" } : {}),
      }) });
      setModal(null);
      await reload();
      notify(editingMaintenance ? "Manutenção atualizada" : "Manutenção planejada");
    } catch(error){ setFormError(error instanceof Error ? error.message : "Falha ao salvar"); }
    finally { setSavingMaintenance(false); }
  }
  async function toggleMaintenance(item:Maintenance) {
    if (!item.done || !item.completedDate) {
      setFormError("");
      setCompletion({
        item,
        completedDate: item.completedDate ?? maintenanceDate(),
        completedMileage: String(item.completedMileage ?? data.vehicle.mileage ?? 0),
        paidCost: item.paidCost == null ? "" : String(item.paidCost).replace(".", ","),
        isOilChange: item.completedDate ? Boolean(item.isOilChange) : isEngineOilService(item.title),
        usedPartIds: item.usedPartIds ?? [],
      });
      return;
    }
    try {
      await api("/api/maintenance", {method:"PATCH",body:JSON.stringify({id:item.id,done:false})});
      await reload();
      notify("Serviço reaberto");
    } catch (error) {
      notifyError(error instanceof Error ? error.message : "Não foi possível reabrir o serviço.");
    }
  }

  async function saveCompletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!completion || savingCompletion) return;
    const paidCost = /^0+(?:[.,]0{1,2})?$/.test(completion.paidCost.trim()) ? 0 : parsePartPrice(completion.paidCost);
    if (paidCost === null || !completion.completedMileage.trim()) {
      setFormError("Informe o valor pago e a quilometragem.");
      return;
    }
    setFormError("");
    setSavingCompletion(true);
    try {
      await api("/api/maintenance", { method: "PATCH", body: JSON.stringify({
        id: completion.item.id, done: true, completedDate: completion.completedDate,
        completedMileage: Number(completion.completedMileage), paidCost, isOilChange: completion.isOilChange,
        usedPartIds: completion.usedPartIds,
      }) });
      setCompletion(null);
      await reload();
      notify(completion.isOilChange ? "Troca de óleo registrada" : "Serviço concluído");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Não foi possível concluir o serviço.");
    } finally {
      setSavingCompletion(false);
    }
  }
  async function deleteMaintenance(id:string) {
    if(!confirm("Excluir esta manutenção?")) return;
    await api("/api/maintenance",{method:"DELETE",body:JSON.stringify({id})}); await reload(); notify("Manutenção excluída");
  }
  function openPartForm(part: Part | null = null) {
    setFormError("");
    setEditingPart(part);
    partPhotoJob.current++;
    setPartPhoto(undefined);
    setPartPhotoBusy(false);
    setPartPhotoError("");
    setPartForm(part ? {
      ...emptyPartForm,
      name: part.name,
      url: part.url ?? "",
      price: partPriceInput(part),
      store: part.store ?? "",
      image: part.image ?? "",
      notes: part.notes ?? "",
      owned: Boolean(part.owned),
      priceSource: part.price_source === "automatic" ? "automatic" : "manual",
    } : emptyPartForm);
    setPriceStatus(null);
    setPriceAttempt(0);
    setPriceEdit(null);
    setPriceError(null);
    setModal("part");
  }

  async function choosePartPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const job = ++partPhotoJob.current;
    setPartPhotoBusy(true);
    setPartPhotoError("");
    try {
      const next = await preparePhotoAsJpeg(file, maxPartPhotoBytes);
      if (job === partPhotoJob.current) setPartPhoto(next);
    } catch (error) {
      if (job === partPhotoJob.current) setPartPhotoError(error instanceof Error ? error.message : "Não foi possível abrir a foto.");
    } finally {
      if (job === partPhotoJob.current) setPartPhotoBusy(false);
    }
  }

  async function savePart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPart || partPhotoBusy || priceStatus?.kind === "checking") return;
    const price = parsePartPrice(partForm.price, { allowZero: true });
    if (price === null || !partForm.name.trim() || !partForm.store.trim()) {
      setFormError("Informe o nome da peça, o preço e o nome da loja ou da pessoa.");
      return;
    }
    const hasLink = Boolean(partForm.url.trim());
    const priceSource = hasLink && partForm.priceSource === "automatic"
      && (!editingPart || partForm.url === editingPart.url || priceStatus?.kind === "found") ? "automatic" : "manual";
    const manualPhoto = partPhoto ? partPhoto.slice("data:image/jpeg;base64,".length) : partPhoto;
    setFormError("");
    setSavingPart(true);
    try {
      if (editingPart) {
        const changes: Record<string, string | number | boolean | null> = Object.fromEntries((["name", "url", "store", "image", "notes"] as const)
          .filter(key => partForm[key] !== (editingPart[key] ?? ""))
          .map(key => [key, partForm[key]]));
        if (manualPhoto !== undefined) changes.manualPhoto = manualPhoto;
        if (partForm.owned !== Boolean(editingPart.owned)) changes.owned = partForm.owned;
        if (!hasPartPrice(editingPart) || price !== editingPart.price || priceSource !== editingPart.price_source) {
          changes.price = price;
          changes.priceRecorded = true;
          changes.priceSource = priceSource;
        }
        if (Object.keys(changes).length) {
          const updated: Part = await api("/api/parts", {
            method: "PATCH",
            body: JSON.stringify({ ...changes, action: "edit", id: editingPart.id, expectedUrl: editingPart.url ?? "" }),
          });
          setData(current => ({ ...current, parts: current.parts.map(part => part.id === updated.id ? updated : part) }));
          notify("Peça atualizada");
        }
      } else {
        await api("/api/parts", { method: "POST", body: JSON.stringify({ ...partForm, price, priceSource, manualPhoto }) });
        await reload();
        setPartsFilter(current => current === "all" ? current : partForm.owned ? "owned" : "wanted");
        notify("Peça salva");
      }
      setModal(null);
    } catch(error){
      setFormError(error instanceof Error ? error.message : "Falha ao salvar a peça.");
    }
    finally { setSavingPart(false); }
  }
  async function deletePart(id:string) {
    if(!confirm("Excluir esta peça?")) return;
    await api("/api/parts",{method:"DELETE",body:JSON.stringify({id})}); await reload(); notify("Peça excluída");
  }
  async function togglePartOwnership(item: Part) {
    if (partBusy) return;
    setPartBusy(item.id);
    setPriceError(null);
    try {
      const { owned } = await api("/api/parts", {
        method: "PATCH", body: JSON.stringify({ id: item.id, action: "owned", owned: !item.owned }),
      });
      setData(current => ({ ...current, parts: current.parts.map(part => part.id === item.id ? { ...part, owned } : part) }));
      notify(owned ? "Peça marcada como já tenho" : "Peça movida para Quero comprar");
    } catch (error) {
      notifyError(error instanceof Error ? error.message : "Não foi possível atualizar a peça.");
    } finally {
      setPartBusy(null);
    }
  }
  async function changeSavedPrice(id: string, action: "refresh" | "manual", price?: string) {
    if (partBusy) return;
    setPartBusy(id);
    setPriceError(null);
    try {
      const updated = await api("/api/parts", { method: "PATCH", body: JSON.stringify({ id, action, price }) });
      setData(current => ({ ...current, parts: current.parts.map(part => part.id === id ? { ...part, ...updated } : part) }));
      setPriceEdit(current => current?.id === id ? null : current);
      notify(action === "refresh" ? "Preço atualizado pela loja" : "Preço salvo");
    } catch (error) {
      setPriceError({ id, message: error instanceof Error ? error.message : "Não foi possível atualizar o preço." });
    } finally {
      setPartBusy(null);
    }
  }

  useEffect(() => {
    const rawUrl = partForm.url;
    if (modal !== "part" || !/^https?:\/\//i.test(rawUrl.trim())) return;
    if (editingPart?.url === rawUrl && priceAttempt === 0) return;
    const controller = new AbortController();
    setPriceStatus({ kind: "checking", message: "Buscando o preço na loja…" });
    const timer = window.setTimeout(async () => {
      try {
        const preview: ProductPreview = await api("/api/product-preview", {
          method: "POST", body: JSON.stringify({ url: rawUrl.trim() }), signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setPartForm(current => {
          if (current.url !== rawUrl) return current;
          const usePrice = preview.price !== null && (current.priceSource === "automatic" || !current.price.trim());
          return {
            ...current,
            name: current.name || preview.name,
            suggestedName: current.name ? current.suggestedName : preview.name,
            price: usePrice ? String(preview.price).replace(".", ",") : current.price,
            priceSource: usePrice ? "automatic" : current.priceSource,
            store: current.store || preview.store,
            suggestedStore: current.store ? current.suggestedStore : preview.store,
            image: current.image || preview.image,
          };
        });
        setPriceStatus({ kind: preview.status, message: partPriceMessage(preview.status) });
      } catch (error) {
        if (!controller.signal.aborted) {
          setPriceStatus({ kind: "error", message: error instanceof Error ? error.message : "Não consegui consultar a loja." });
        }
      }
    }, priceAttempt ? 350 : 750);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [partForm.url, modal, priceAttempt, editingPart]);

  function setVehiclePhoto(photo: string) {
    setData(current => ({ ...current, vehicle: { ...current.vehicle, photo } }));
  }

  function setPhotoBackground(photoBackground: string | null) {
    setData(current => ({ ...current, vehicle: { ...current.vehicle, photoBackground } }));
  }

  function updateVehicleField(key: string, value: string | number | null) {
    const identityChanged = ["brand", "model", "year", "engine", "fuel"].includes(key);
    setData(current => ({ ...current, vehicle: { ...current.vehicle,
      motulGuideId: identityChanged ? null : current.vehicle.motulGuideId, [key]: value,
    } }));
  }

  function selectMotulVehicle(selection: MotulVehicleSelection) {
    setData(current => {
      const sameVehicle = current.vehicle.brand.toLowerCase() === selection.brand.toLowerCase()
        && current.vehicle.model.toLowerCase() === selection.model.toLowerCase()
        && Number(current.vehicle.year) === selection.year && current.vehicle.engine.toLowerCase() === selection.engine.toLowerCase();
      return { ...current, vehicle: { ...current.vehicle, ...selection, fuel: sameVehicle ? current.vehicle.fuel : "" } };
    });
    notify("Veículo preenchido. Salve para consultar o óleo.");
  }

  async function applyPhotoCutout(photo: string, job: number) {
    setPhotoStatus("Recortando o fundo da foto…");
    try {
      const cutout = await removeVehicleBackground(photo);
      if (job !== photoJob.current) return;
      originalPhoto.current = photo;
      setVehiclePhoto(cutout);
      setPhotoStatus("Fundo recortado. Escolha a cor e salve o veículo.");
    } catch {
      if (job === photoJob.current) setPhotoStatus(appErrorText("Não consegui recortar esta foto. O original foi mantido. Tente uma imagem mais iluminada.", errorLanguage));
    }
  }

  async function photoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const job = ++photoJob.current;
    setPhotoBusy(true);
    setPhotoStatus("Preparando a foto…");
    try {
      const photo = await prepareVehiclePhoto(file);
      if (job !== photoJob.current) return;
      originalPhoto.current = "";
      setVehiclePhoto(photo);
      if (isCutoutPhoto(photo)) setPhotoStatus("Foto pronta. Salve o veículo para aplicar o efeito.");
      else await applyPhotoCutout(photo, job);
    } catch (error) {
      if (job === photoJob.current) setPhotoStatus(appErrorText(error instanceof Error ? error.message : "Não consegui abrir a foto.", errorLanguage));
    } finally {
      if (job === photoJob.current) setPhotoBusy(false);
    }
  }

  async function cutSavedPhoto() {
    if (!data.vehicle.photo || photoBusy) return;
    const job = ++photoJob.current;
    setPhotoBusy(true);
    await applyPhotoCutout(data.vehicle.photo, job);
    if (job === photoJob.current) setPhotoBusy(false);
  }

  function removePhoto() {
    photoJob.current++;
    originalPhoto.current = "";
    setPhotoBusy(false);
    setPhotoStatus("");
    setVehiclePhoto("");
  }

  if(loading) return <main className="loading-screen"><span className="loader"/>Carregando sua garagem...</main>;

  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand dashboard-brand" onClick={() => openView(defaultView)}><MyCarMark/><span><b>MyCar</b></span></button>
      <DashboardNavigation view={view} alertCount={alerts.length} onSelect={openView}/>
      <div className="secure-note"><strong>✓ Seus dados estão seguros</strong><small>Sincronizados com sua conta.</small></div>
      <button className="signout" disabled={signingOut} onClick={signOut}>{signingOut ? "Saindo…" : "Sair da conta"}</button>
    </aside>
    <main className="main-content">
      <header className={`topbar${view === "comunidade" ? " community-topbar" : ""}`}>
        <div>
          {view !== "comunidade" && <p className="eyebrow">{new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"}).toUpperCase()}</p>}
          <h1 id="titulo-do-painel" tabIndex={-1}>{dashboardTitles[view]}</h1>
        </div>
        <div className="topbar-actions">
          <button type="button" className="notification-button" aria-label="Abrir alertas de serviços"
            onClick={() => openView("manutencoes", "alertas-servicos")}>
            ♢{alerts.length > 0 && <b>{alerts.length}</b>}
          </button>
          {view !== "comunidade" && <span className="cloud-badge">● Sincronizado</span>}
          {view === "garagem" && <button type="button" className="notification-button garage-settings-button"
            aria-label="Abrir configurações" aria-haspopup="dialog" aria-controls="garage-settings-dialog" title="Configurações"
            onClick={() => settingsDialog.current?.showModal()}>
            <span aria-hidden="true">⚙︎</span>
          </button>}
        </div>
      </header>

      {view === "garagem" && <>
        <section className="hero-card">
          <div>
            <span className="pill">● {pending.length?`${pending.length} serviço${pending.length>1?"s":""} planejado${pending.length>1?"s":""}`:"Tudo em dia"}</span>
            <h2>{carName}</h2>
            <p>{[data.vehicle.brand&&data.vehicle.model?`${data.vehicle.brand} ${data.vehicle.model}`:"",data.vehicle.year,data.vehicle.mileage?`${number(data.vehicle.mileage)} km`:""].filter(Boolean).join(" • ")||"Adicione os dados do seu veículo e acompanhe o que precisa ser feito."}</p>
            <div className="hero-actions">
              <button className="primary-button" onClick={() => openMaintenanceForm()}>+ Planejar manutenção</button>
              <button className="ghost-button" onClick={() => focusDashboardDestination("dados-veiculo")}>Editar meu carro</button>
            </div>
          </div>
          <div className={data.vehicle.photo
            ? "hero-car hero-car-photo " + photoStageClass
            : data.vehicle.plate ? "hero-car" : "hero-car hero-car-placeholder"}
            style={photoStyle}>
            {data.vehicle.photo ? <img src={data.vehicle.photo} alt={`Foto de ${carName}`}/> : <span aria-hidden="true">▰</span>}
            <small>{data.vehicle.plate || "SEU CARRO"}</small>
          </div>
        </section>
        <div className="stats">
          <SummaryCard icon="⌁" label="Próxima manutenção" value={next ? dateLabel(next.date) : "Nenhuma"}
            detail={next?.title || "Planeje o primeiro serviço"} onClick={() => openView("manutencoes")}/>
          <SummaryCard icon="✓" label="Serviços concluídos" value={data.maintenance.filter(item => item.done).length}
            detail="no seu histórico" onClick={() => openView("manutencoes")}/>
          <PartsSummaryCard inventory={partsInventory} onOpen={filter => {
            setPartsFilter(filter);
            openView("pecas");
          }}/>
        </div>
        <ProjectDiary vehicle={communityVehicleLabel} identity={publishingIdentity} parts={data.parts.map(part => ({ id: part.id, label: part.name }))}
          services={data.maintenance.map(service => ({ id: service.id, label: service.title }))}/>
        <div className="dashboard-columns">
          <section className="panel">
            <div className="section-head">
              <div><p className="eyebrow">AGENDA</p><h3>Próximas manutenções</h3></div>
              <button onClick={() => openView("manutencoes")}>Ver todas</button>
            </div>
            {pending.length ? <div className="upcoming-list">{pending.slice(0, 3).map(item => <div className="upcoming" key={item.id}>
              <time>{dateLabel(item.date)}</time>
              <div><strong>{item.title}</strong><small>{item.mileage ? `${number(item.mileage)} km` : "Sem quilometragem"}
                {item.cost ? ` • ${money(item.cost)}` : ""}</small></div>
              {item.category && <span>{item.category}</span>}
            </div>)}</div> : <Empty icon="⌁" title="Nenhuma manutenção planejada" text="Adicione o próximo serviço para começar."/>}
          </section>
          <section className="panel mileage-card">
            <p className="eyebrow">ODÔMETRO</p>
            <h3>Quilometragem atual</h3>
            <strong>{number(data.vehicle.mileage)} <small>km</small></strong>
            <button className="dark-button" onClick={() => focusDashboardDestination("quilometragem-veiculo")}>Atualizar quilometragem</button>
          </section>
        </div>
        <section className={`panel oil-card ${oil.due}`}>
          <div>
            <p className="eyebrow">ÓLEO DO MOTOR</p>
            <h3 id="recomendacao-oleo" tabIndex={-1}>Óleo do seu carro</h3>
            <OilLookupNotice lookup={lookupView} retry={retryOilLookup}/>
          </div>
          <div className="oil-actions">
            {(mayPlanOil || oil.due !== "unknown") && <span className={`oil-status ${oil.due}`}>{oil.due === "overdue" ? "Troca vencida" : oil.due === "soon" ? "Troca próxima" : oil.due === "ok" ? "Dentro do prazo" : "Informe a última troca"}</span>}
            {nextOilChange && <p className="oil-due-details">Próxima troca até <strong>{nextOilChange}</strong></p>}
            <button className="dark-button" onClick={mayPlanOil ? planOilChange : () => focusDashboardDestination("dados-oleo")}>{mayPlanOil ? "Planejar troca" : "Ver dados do óleo"}</button>
          </div>
        </section>
      </>}

      {view === "manutencoes" && <section>
        <SectionIntro eyebrow="SEU PLANO DE CUIDADOS" title="Serviços" text="Acompanhe os alertas, agende manutenções e consulte seu histórico."
          button="+ Nova manutenção" onClick={() => openMaintenanceForm()}/>
        <div className="community-question-entry">
          <button type="button" className="ghost-button" onClick={() => askCommunity("manutencao")}>Perguntar à comunidade</button>
        </div>
        <section className="service-alerts" aria-labelledby="alertas-servicos">
          <h3 id="alertas-servicos" tabIndex={-1}>Alertas de manutenção</h3>
          {alerts.length > 0 ? <div className="alert-list">
            {alerts.map(item => <article className={`alert-card ${item.severity}`} key={item.id}>
              <span aria-hidden="true">{item.severity === "urgent" ? "!" : "◷"}</span>
              <div><strong>{item.title}</strong><p>{item.text}</p></div>
              <button type="button" onClick={() => openView(item.target, item.destination)}>Ver detalhes</button>
            </article>)}
          </div> : <p className="service-alert-empty">Nenhum aviso pendente.</p>}
          <details className="panel service-alert-preferences" open={reminderSettingsOpen}
            onToggle={event => setReminderSettingsOpen(event.currentTarget.open)}>
            <summary>Preferências de avisos</summary>
            {reminderSettingsOpen && <>
              <PushControls/>
              <form className="notification-settings" onSubmit={saveReminderSettings}>
                <div><h4>Quando avisar</h4><p>Escolha quantos dias antes de uma manutenção você quer receber o alerta.</p></div>
                <label>Antecedência<input name="days" type="number" min="1" max="90" step="1" required
                  key={data.vehicle.notificationDaysBefore} defaultValue={data.vehicle.notificationDaysBefore || 7}/><span>dias</span></label>
                <button className="primary-button" disabled={savingReminderSettings}>
                  {savingReminderSettings ? "Salvando…" : "Salvar preferência"}
                </button>
              </form>
            </>}
          </details>
        </section>
        <div className="service-history-actions">
          <a className="ghost-button" href="/api/maintenance/history">Baixar histórico em PDF</a>
        </div>
        <section className="service-costs" aria-label="Gastos com serviços">
          <div className="parts-filters" role="group" aria-label="Selecionar total de serviços">
            {serviceCostViews.map(option => <button key={option.id} type="button" aria-pressed={option.id === serviceCostView}
              onClick={() => setServiceCostView(option.id)}>{option.label}</button>)}
          </div>
          <div className="parts-total" aria-live="polite"><span>{activeServiceCost?.detail}</span>
            <strong>{money(serviceCosts[serviceCostView] / 100)}</strong>
          </div>
        </section>
        <div className="item-list">
          {data.maintenance.length ? data.maintenance.map(item => {
            const linkedParts = linkedPartsFor(item);
            return <article id={`servico-${item.id}`} tabIndex={-1}
            className={`maintenance-item ${item.done ? "done" : ""}`} key={item.id}>
            <button type="button" className="check"
              aria-label={`${item.done && item.completedDate ? "Reabrir" : "Registrar conclusão de"} ${item.title}`}
              onClick={() => toggleMaintenance(item)}>{item.done ? "✓" : ""}</button>
            <div>
              <strong>{item.title}</strong>
              {item.done && item.completedDate
                ? <p>{dateLabel(item.completedDate)} • {number(item.completedMileage ?? 0)} km • {money(item.paidCost ?? 0)} pagos</p>
                : <p>{dateLabel(item.date)}{item.category ? ` • ${item.category}` : ""}{item.mileage ? ` • ${number(item.mileage)} km` : ""}{item.cost ? ` • ${money(item.cost)} estimados` : ""}</p>}
              {item.notes && <small>{item.notes}</small>}
            </div>
            <button className="delete-button" aria-label={`Excluir ${item.title}`} onClick={() => deleteMaintenance(item.id)}>×</button>
            <div className="service-card-details">
              {linkedParts.length > 0 && <ul className="service-linked-parts">
                {linkedParts.map(part => <li key={part.id}><span>{part.name}</span>
                  <small>{item.done ? (item.usedPartIds?.includes(part.id) ? "Usada" : "Sem uso registrado")
                    : part.owned ? "Já tenho" : `Falta comprar${part.priceRecorded ? ` · ${money(part.price)}` : ""}`}</small>
                </li>)}
              </ul>}
              {item.done ? <ServiceReceipts serviceId={item.id} receipts={item.receipts ?? []}
                onAdded={receipt => updateReceipts(item.id, receipts => [...receipts, receipt])}
                onRemoved={id => updateReceipts(item.id, receipts => receipts.filter(receipt => receipt.id !== id))}/>
                : <div className="community-head-actions">
                  <button className="ghost-button" type="button" onClick={() => openMaintenanceForm(item)}>Editar manutenção</button>
                  <button className="ghost-button" type="button" onClick={() => setWorkshopSheet({
                    title: item.title, vehicle: communityVehicleLabel ?? undefined, date: item.date,
                    mileage: item.mileage, estimate: item.cost > 0 ? item.cost : undefined, notes: item.notes, parts: linkedParts,
                  })}>Ficha para oficina</button>
                </div>}
            </div>
          </article>;
          }) : <Empty icon="⌁" title="Nada por aqui ainda" text="Crie sua primeira manutenção planejada."/>}
        </div>
      </section>}

      {view === "pecas" && (
        <section>
          <SectionIntro eyebrow="MINHAS PEÇAS" title="Peças salvas" text="Organize as peças que você já tem e as que quer comprar."
            button="+ Salvar peça" onClick={() => openPartForm()}/>
          <div className="community-question-entry">
            <button type="button" className="ghost-button" onClick={() => askCommunity("pecas")}>Perguntar à comunidade</button>
          </div>
          <div className="parts-filters" role="group" aria-label="Filtrar peças">
            {partFilters.map(filter => <button key={filter.id} type="button" aria-pressed={partsFilter === filter.id}
              onClick={() => setPartsFilter(filter.id)}>{filter.label}</button>)}
          </div>
          <div className="parts-total"><span>{partFilters.find(filter => filter.id === partsFilter)?.total}</span><strong>{money(partsInventory[partsFilter].cents / 100)}</strong></div>
          <div className="parts-grid">
            {visibleParts.length ? visibleParts.map(item => (
              <article className="part-card" key={item.id}>
                {(item.manualPhotoVersion || item.image) && <img src={manualPartPhoto(item) || item.image} alt="" loading="lazy" referrerPolicy="no-referrer"/>}
                <button className="delete-button" aria-label="Excluir peça" disabled={partBusy !== null} onClick={() => deletePart(item.id)}>×</button>
                <h3>{item.name}</h3>
                <p>{item.store || "Loja ou pessoa não informada"}</p>
                <strong>{hasPartPrice(item) ? money(item.price) : "Preço não informado"}</strong>
                <label className="part-ownership"><input type="checkbox" checked={Boolean(item.owned)}
                  disabled={partBusy !== null} onChange={() => togglePartOwnership(item)}/>Já tenho</label>
                {item.url && item.price > 0 && item.price_source === "automatic" && <small className="auto-tag">Preço encontrado na loja</small>}
                {item.url && <a className="part-store-link" href={item.url} target="_blank" rel="noreferrer">Abrir link da peça</a>}
                <div className="part-price-actions">
                  <button type="button" className="ghost-button" disabled={partBusy !== null} onClick={() => openPartForm(item)}>
                    Editar peça
                  </button>
                  {item.url && <button className="lookup-button" type="button" disabled={partBusy !== null} onClick={() => changeSavedPrice(item.id, "refresh")}>
                    {partBusy === item.id ? "Aguarde…" : item.price ? "Atualizar preço" : "Buscar preço"}
                  </button>}
                  <button className="ghost-button" type="button" disabled={partBusy !== null}
                    onClick={() => { setPriceError(null); setPriceEdit({ id: item.id, value: partPriceInput(item) }); }}>
                    Informar preço
                  </button>
                </div>
                {priceEdit?.id === item.id && (
                  <form className="part-price-editor" onSubmit={event => { event.preventDefault(); changeSavedPrice(item.id, "manual", priceEdit.value); }}>
                    <label>Preço em reais<input inputMode="decimal" required placeholder="Ex.: 2.878,88" value={priceEdit.value}
                      onChange={event => setPriceEdit({ id: item.id, value: event.target.value })}/></label>
                    <div className="part-price-actions">
                      <button type="submit" className="primary-button" disabled={partBusy !== null}>Salvar preço</button>
                      <button type="button" className="ghost-button" disabled={partBusy !== null}
                        onClick={() => { setPriceEdit(null); setPriceError(null); }}>Cancelar</button>
                    </div>
                  </form>
                )}
                {priceError?.id === item.id && <p className="lookup-status part-price-error" role="status"><LocalizedError message={priceError.message} /></p>}
              </article>
            )) : <Empty icon="◇" title={partsFilter === "owned" ? "Nenhuma peça marcada como Já tenho"
              : partsFilter === "wanted" ? "Nenhuma peça a comprar" : "Sua lista está vazia"}
              text={partsFilter === "owned" ? "Marque Já tenho nas peças da lista ou cadastre uma peça que você já tem."
                : "Cadastre uma peça para organizar sua lista."}/>}
          </div>
        </section>
      )}

      {(view === "comunidade" || communityVisited) && <div hidden={view !== "comunidade"}>
        <Community key={data.account?.communityPreferencesKey} active={view === "comunidade"}
          vehicle={communityVehicleLabel} preferencesKey={data.account?.communityPreferencesKey} question={communityQuestion}
          identity={publishingIdentity} createPageRequest={createPageRequest}
          initialDiscussion={communityDiscussion} onOpenGarage={() => openView("garagem", "dados-veiculo")}
          parts={data.parts.filter(part => part.store.trim() && hasPartPrice(part))} onPartSaved={() => { void reload(); }}/>
      </div>}

      {view === "garagem" && <section className="garage-editor" aria-labelledby="dados-veiculo">
        <div className="section-intro"><div>
          <h2 id="dados-veiculo" tabIndex={-1}>Editar veículo</h2>
          <p>Salve a identificação do carro para consultar o óleo automaticamente.</p>
        </div></div>
        <div className="garage-grid"><section className="panel photo-panel">
          <div className={data.vehicle.photo ? "photo-preview " + photoStageClass : "photo-preview"} style={photoStyle}>
            {data.vehicle.photo ? <img src={data.vehicle.photo} alt="Foto do carro"/> : <div><span>▧</span><strong>Adicione uma foto</strong><small>JPG, PNG ou WEBP</small></div>}
          </div>
          <label className="dark-button file-button">
            {photoBusy ? "Preparando foto…" : "Escolher foto"}
            <input className="photo-file-input" type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy || savingVehicle} onChange={photoChange}/>
          </label>
          {data.vehicle.photo && (
            <div className="photo-tools">
              {!photoIsCutout && <button type="button" className="ghost-button" disabled={photoBusy || savingVehicle} onClick={cutSavedPhoto}>Recortar fundo</button>}
              {originalPhoto.current && <button type="button" className="ghost-button" disabled={photoBusy || savingVehicle} onClick={() => { setVehiclePhoto(originalPhoto.current); originalPhoto.current = ""; setPhotoStatus("Foto original restaurada."); }}>Desfazer recorte</button>}
              <button type="button" className="remove-photo" disabled={savingVehicle} onClick={removePhoto}>Remover foto</button>
            </div>
          )}
          {photoStatus && <p className="photo-status" role="status">{photoStatus}</p>}
          {photoIsCutout && <fieldset className="photo-background-controls" disabled={photoBusy || savingVehicle}>
            <legend>Cor do fundo</legend>
            <div className="photo-background-options">
              {photoBackgroundOptions.map(({ label, value, swatch }) => (
                <button key={label} type="button" aria-pressed={photoBackground === value}
                  onClick={() => setPhotoBackground(value)}>
                  <span style={{ backgroundColor: swatch }} aria-hidden="true"/>
                  {label}
                </button>
              ))}
            </div>
            <label className="photo-custom-color">
              Cor personalizada
              <input type="color" value={photoBackground ?? photoBackgroundOptions[0].swatch}
                onChange={event => setPhotoBackground(event.target.value)}/>
            </label>
          </fieldset>}
        </section><form className="panel vehicle-form" onSubmit={saveVehicle}><p className="eyebrow">DADOS DO CARRO</p><h3>Identificação</h3>
        <MotulPicker onSelect={selectMotulVehicle}/>
        <div className="form-grid">{[["nickname","Apelido do carro","Meu Civic"],["plate","Placa","ABC1D23"],["brand","Marca","Honda"],["model","Modelo","Civic"],["year","Ano-modelo","2022"],["mileage","Quilometragem atual","45000"]].map(([key,label,placeholder])=><label key={key}>{label}
          <input id={key === "mileage" ? "quilometragem-veiculo" : undefined} type={["year","mileage"].includes(key)?"number":"text"} placeholder={placeholder} value={String(data.vehicle[key as keyof Vehicle]??"")} onChange={event=>updateVehicleField(key, ["year","mileage"].includes(key) ? Number(event.target.value) : event.target.value)}/>
        </label>)}</div>
        <div className="form-divider"/>
        <h3>Motorização</h3>
        <div className="form-grid"><label>Motor ou código do motor<input placeholder="Ex.: 1.0 turbo" value={data.vehicle.engine||""} onChange={event=>updateVehicleField("engine", event.target.value)}/></label><label>Combustível<select value={data.vehicle.fuel||""} onChange={event=>updateVehicleField("fuel", event.target.value)}><option value="">Selecione</option>{["Flex","Gasolina","Etanol","Diesel","Híbrido"].map(x=><option key={x}>{x}</option>)}</select></label></div>
        <div className="form-divider"/>
        <h3 id="dados-oleo" tabIndex={-1}>Dados da troca de óleo</h3>
        <div className="form-grid oil-form-grid">
          <label>Data da última troca<input type="date" value={data.vehicle.lastOilChangeDate?.slice(0, 10) || ""}
            onChange={event => updateVehicleField("lastOilChangeDate", event.target.value)}/></label>
          <label>Km na última troca<input type="number" min="0" placeholder="40000" value={data.vehicle.lastOilChangeMileage ?? ""}
            onChange={event => updateVehicleField("lastOilChangeMileage", event.target.value === "" ? null : event.target.valueAsNumber)}/></label>
          <label>Intervalo da troca (km)<input type="number" min="1" placeholder="10000" value={data.vehicle.oilChangeKm || ""}
            onChange={event => updateVehicleField("oilChangeKm", Number(event.target.value))}/></label>
          <label>Intervalo da troca (meses)<input type="number" min="1" max="60" placeholder="12" value={data.vehicle.oilChangeMonths || ""}
            onChange={event => updateVehicleField("oilChangeMonths", Number(event.target.value))}/></label>
        </div>
        <details className="oil-optional-fields">
          <summary>Dados opcionais</summary>
          <div className="form-grid oil-form-grid">
            <label>Viscosidade SAE<input placeholder="Ex.: 5W-30" value={data.vehicle.oilViscosity || ""}
              onChange={event => updateVehicleField("oilViscosity", event.target.value)}/></label>
            <label>Norma exigida<input placeholder="Ex.: API SP / ILSAC GF-6" value={data.vehicle.oilSpec || ""}
              onChange={event => updateVehicleField("oilSpec", event.target.value)}/></label>
            <label>Capacidade com filtro (L)<input type="number" min="0.1" max="20" step="0.01" placeholder="Ex.: 4,25"
              value={String(data.vehicle.oilCapacity ?? "")} onChange={event => updateVehicleField("oilCapacity", event.target.value)}/></label>
          </div>
        </details>
        <div className="garage-vehicle-actions">
          <button className="primary-button" disabled={savingVehicle || photoBusy}>{savingVehicle ? "Salvando…" : "Salvar veículo e consultar óleo"}</button>
          {communityVehicleLabel && <a className="ghost-button" href="/dashboard?view=comunidade">Ver na comunidade</a>}
        </div>
        </form></div>
      </section>}
    </main>

    <DashboardNavigation view={view} alertCount={alerts.length} onSelect={openView} mobile/>

    {workshopSheet && <WorkshopSheetDialog sheet={workshopSheet} onClose={() => setWorkshopSheet(null)}/>}

    {view === "garagem" && <dialog ref={settingsDialog} id="garage-settings-dialog" className="garage-settings-dialog"
      aria-labelledby="garage-settings-title">
      <section className="garage-settings-content">
        <header className="garage-settings-header">
          <h2 id="garage-settings-title">Configurações</h2>
          <button type="button" className="ghost-button dialog-close" aria-label="Fechar"
            onClick={() => settingsDialog.current?.close()}>×</button>
        </header>
        <PublishingIdentitySwitch identity={publishingIdentity} onCreatePage={() => {
          settingsDialog.current?.close();
          setCreatePageRequest(value => value + 1);
          openView("comunidade");
        }}/>
        <GarageVisibilitySettings parts={data.parts.map(({ id, name, owned }) => ({ id, name, owned: Boolean(owned) }))}/>
        <ThemeToggle/>
        {data.account && <AccountSettings {...data.account} />}
        <button type="button" className="ghost-button garage-settings-sign-out" disabled={signingOut} onClick={signOut}>
          {signingOut ? "Saindo…" : "Sair da conta"}
        </button>
      </section>
    </dialog>}

    {modal === "maintenance" && (
      <DashboardFormDialog title={editingMaintenance ? "Editar manutenção" : "Planejar manutenção"} values={maintenanceForm}
        busy={savingMaintenance} error={formError} submitText={savingMaintenance ? "Salvando…" : "Salvar manutenção"}
        onDismiss={() => setModal(null)} onSubmit={saveMaintenance}>
          <label>Serviço<input required placeholder="Ex.: Troca de óleo e revisão dos freios" value={maintenanceForm.title}
            onChange={event => setMaintenanceForm({ ...maintenanceForm, title: event.target.value })}/></label>
          <div className="form-grid">
            <label>Data prevista<input required type="date" value={maintenanceForm.date}
              onChange={event => setMaintenanceForm({ ...maintenanceForm, date: event.target.value })}/></label>
            <label>Quilometragem prevista<input type="number" placeholder="50000" value={maintenanceForm.mileage}
              onChange={event => setMaintenanceForm({ ...maintenanceForm, mileage: event.target.value })}/></label>
            <label>Custo estimado<input inputMode="decimal" placeholder="350,00" value={maintenanceForm.cost}
              onChange={event => setMaintenanceForm({ ...maintenanceForm, cost: event.target.value })}/></label>
          </div>
          <label>Observações<textarea rows={3} placeholder="Descreva os serviços que serão feitos" value={maintenanceForm.notes}
            onChange={event => setMaintenanceForm({ ...maintenanceForm, notes: event.target.value })}/></label>
          <ServicePartPicker
            parts={[...partsForServices.values(), ...(editingMaintenance ? linkedPartsFor(editingMaintenance).filter(part => !partsForServices.has(part.id)) : [])]}
            selected={maintenanceForm.partIds} onSelect={partIds => setMaintenanceForm(current => ({ ...current, partIds }))}/>
      </DashboardFormDialog>
    )}

    {completion && <DashboardFormDialog title="Registrar conclusão" values={completion}
      busy={savingCompletion} error={formError} submitText={savingCompletion ? "Registrando…" : "Concluir serviço"}
      onDismiss={() => setCompletion(null)} onSubmit={saveCompletion}>
        <strong>{completion.item.title}</strong>
        <div className="form-grid">
          <label>Data do serviço<input type="date" required max={maintenanceDate()} value={completion.completedDate}
            onChange={event => setCompletion({ ...completion, completedDate: event.target.value })}/></label>
          <label>Quilometragem (km)<input type="number" required min="0" step="1" value={completion.completedMileage}
            onChange={event => setCompletion({ ...completion, completedMileage: event.target.value })}/></label>
          <label>Valor pago (R$)<input inputMode="decimal" required placeholder="0,00" value={completion.paidCost}
            onChange={event => setCompletion({ ...completion, paidCost: event.target.value })}/></label>
        </div>
        <label className="completion-oil"><input type="checkbox" checked={completion.isOilChange}
          onChange={event => setCompletion({ ...completion, isOilChange: event.target.checked })}/>
          Foi uma troca de óleo do motor</label>
        <ServicePartPicker completing parts={linkedPartsFor(completion.item)} selected={completion.usedPartIds}
          onSelect={usedPartIds => setCompletion({ ...completion, usedPartIds })}/>
    </DashboardFormDialog>}

    {modal === "part" && (
      <DashboardFormDialog title={editingPart ? "Editar peça" : "Salvar peça"} values={[partForm, partPhoto !== undefined || partPhotoBusy]}
        busy={savingPart} saveDisabled={partPhotoBusy || priceStatus?.kind === "checking"} error={formError}
        submitText={savingPart ? "Salvando…" : editingPart ? "Salvar alterações" : "Salvar peça"}
        onDismiss={() => setModal(null)} onSubmit={savePart}>
          <label>Link da peça (opcional)<input type="url" maxLength={2000} placeholder="https://loja.com/produto" value={partForm.url}
            onChange={event => {
              const url = event.target.value;
              setPartForm(current => ({
                ...current, url, image: "",
                name: url.trim() && current.name === current.suggestedName ? "" : current.name,
                store: url.trim() && current.store === current.suggestedStore ? "" : current.store,
                suggestedName: "", suggestedStore: "",
                priceSource: url.trim() ? current.priceSource : "manual",
              }));
              setPriceStatus(null);
            }}/></label>
          {priceStatus && <p className={"lookup-status" + (priceStatus.kind === "found" ? " success" : "")} role="status">{priceStatus.kind === "error" ? <LocalizedError message={priceStatus.message} /> : priceStatus.message}</p>}
          {/^https?:\/\//i.test(partForm.url.trim()) && <button type="button" className="lookup-button" disabled={savingPart || priceStatus?.kind === "checking"}
            onClick={() => setPriceAttempt(attempt => attempt + 1)}>Buscar dados da loja novamente</button>}
          <label>Nome da peça<input required maxLength={160} placeholder="Ex.: Kit de pastilhas dianteiras" value={partForm.name} onChange={event => setPartForm(current => ({ ...current, name: event.target.value }))}/></label>
          <div className="form-grid">
            <label>Preço<input required inputMode="decimal" placeholder="189,90" value={partForm.price}
              onChange={event => setPartForm(current => ({ ...current, price: event.target.value, priceSource: "manual" }))}/></label>
            <label>Loja ou pessoa<input required maxLength={100} placeholder="Ex.: Autopeças Silva ou João" value={partForm.store}
              onChange={event => setPartForm(current => ({ ...current, store: event.target.value }))}/></label>
          </div>
          <label className="part-ownership"><input type="checkbox" checked={partForm.owned}
            onChange={event => setPartForm(current => ({ ...current, owned: event.target.checked }))}/>Já tenho esta peça</label>
          <fieldset className="part-photo-field">
            <legend>Foto da peça (opcional)</legend>
            {partPhotoPreview && <figure className="part-photo-preview">
              <img src={partPhotoPreview} alt="Prévia da foto da peça" referrerPolicy="no-referrer"/>
              <figcaption>{manualPhotoPreview ? "Foto enviada por você" : "Foto da loja"}</figcaption>
            </figure>}
            <div className="part-photo-actions">
              <label className="ghost-button file-button">
                {partPhotoBusy ? "Preparando foto…" : manualPhotoPreview ? "Trocar minha foto" : "Adicionar minha foto"}
                <input type="file" className="photo-file-input" accept="image/*" disabled={savingPart || partPhotoBusy} onChange={choosePartPhoto}/>
              </label>
              {manualPhotoPreview && <button type="button" className="ghost-button" disabled={savingPart || partPhotoBusy}
                onClick={() => { setPartPhoto(null); setPartPhotoError(""); }}>
                {partForm.image ? "Usar foto da loja" : "Remover minha foto"}
              </button>}
            </div>
            {partPhotoError && <p className="photo-status" role="alert"><LocalizedError message={partPhotoError} /></p>}
          </fieldset>
          <label>Observação<textarea rows={3} maxLength={500} value={partForm.notes} onChange={event => setPartForm(current => ({ ...current, notes: event.target.value }))}/></label>
      </DashboardFormDialog>
    )}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </div>;
}

function DashboardNavigation({ view, alertCount, onSelect, mobile = false }: {
  view: DashboardView; alertCount: number; onSelect: (view: DashboardView) => void; mobile?: boolean;
}) {
  return <nav className={mobile ? "mobile-nav" : undefined} aria-label="Navegação do MyCar">
    {dashboardTabs.map(({ id, icon, label, desktop }) => {
      const alertsLabel = id === "manutencoes" && alertCount > 0
        ? `${alertCount} ${alertCount === 1 ? "alerta" : "alertas"} de manutenção` : "";
      const accessibleLabel = mobile ? [label, alertsLabel].filter(Boolean).join(", ") : undefined;
      return <button key={id} type="button" className={view === id ? "active" : ""}
        aria-label={accessibleLabel} aria-current={view === id ? "page" : undefined} onClick={() => onSelect(id)}>
        <span aria-hidden="true">{icon}</span>{!mobile && desktop}
        {alertsLabel && <b className={mobile ? undefined : "nav-count"} aria-hidden={mobile || undefined}
          aria-label={mobile ? undefined : alertsLabel}>{alertCount}</b>}
      </button>;
    })}
  </nav>;
}

function SummaryCard({ icon, label, value, detail, onClick }: {
  icon: string; label: string; value: string | number; detail: string; onClick: () => void;
}) {
  return <button type="button" className="summary-card" onClick={onClick}>
    <span className="summary-card-icon" aria-hidden="true">{icon}</span>
    <span className="summary-card-content">
      <small>{label}</small>
      <strong>{value}</strong>
      <span className="summary-card-detail">{detail}</span>
    </span>
    <span className="summary-card-arrow" aria-hidden="true">›</span>
  </button>;
}

function PartsSummaryCard({ inventory, onOpen }: { inventory: PartInventory; onOpen: (filter: PartFilter) => void }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovering, setHovering] = useState(false);
  const swipeStart = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const ignoreSwipeClick = useRef(false);
  const current = partSummaryViews[index];
  const summary = inventory[current.id];

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function respectMotionPreference() {
      if (motion.matches) setPlaying(false);
    }
    respectMotionPreference();
    motion.addEventListener("change", respectMotionPreference);
    return () => motion.removeEventListener("change", respectMotionPreference);
  }, []);

  useEffect(() => {
    if (!playing || hovering) return;
    const interval = window.setInterval(() => {
      if (!document.hidden && !swipeStart.current) setIndex(value => (value + 1) % partSummaryViews.length);
    }, 5_000);
    return () => window.clearInterval(interval);
  }, [playing, hovering]);

  function startSwipe(event: PointerEvent<HTMLDivElement>) {
    swipeStart.current = null;
    if (!event.isPrimary) return;
    ignoreSwipeClick.current = false;
    if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
    swipeStart.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function finishSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    swipeStart.current = null;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const distance = Math.abs(dx);
    ignoreSwipeClick.current = Math.hypot(dx, dy) > 12;
    if (distance < 36 || distance < Math.abs(dy) * 1.5) return;
    const direction = dx < 0 ? 1 : -1;
    setPlaying(false);
    setIndex(value => (value + direction + partSummaryViews.length) % partSummaryViews.length);
  }

  return <div className="parts-summary" role="group" aria-label="Resumo das peças salvas"
    onFocusCapture={event => { if (event.target.matches(":focus-visible")) setPlaying(false); }}
    onPointerEnter={event => { if (event.pointerType === "mouse") setHovering(true); }}
    onPointerLeave={event => { if (event.pointerType === "mouse") setHovering(false); }}>
    <div className="parts-summary-controls" role="group" aria-label="Alterar o resumo">
      <button type="button" className="parts-summary-play" aria-label={playing ? "Pausar alternância" : "Retomar alternância"}
        onClick={() => setPlaying(value => !value)}><span aria-hidden="true">{playing ? "Ⅱ" : "▶"}</span></button>
      {partSummaryViews.map((item, position) => (
        <button key={item.id} type="button" className="parts-summary-dot" aria-label={item.action}
          aria-pressed={position === index} onClick={() => { setPlaying(false); setIndex(position); }}/>
      ))}
    </div>
    <div className="parts-summary-swipe" onPointerDown={startSwipe} onPointerUp={finishSwipe}
      onPointerCancel={() => { swipeStart.current = null; }}
      onClickCapture={event => {
        if (!ignoreSwipeClick.current || event.detail === 0) return;
        ignoreSwipeClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}>
      <SummaryCard icon="◇" label={`Peças salvas · ${current.label}`} value={summary.count}
        detail={money(summary.cents / 100)} onClick={() => onOpen(current.id)}/>
    </div>
  </div>;
}

function OilLookupNotice({ lookup, retry }: {
  lookup: OilLookupView;
  retry: () => void;
}) {
  return (
    <div className="oil-lookup" role="status">
      {"url" in lookup ? <MotulOptions catalog={lookup}/> : <p>{lookup.message}</p>}
      {lookup.status === "unavailable" && (
        <button type="button" className="ghost-button oil-retry" onClick={retry}>Consultar novamente</button>
      )}
    </div>
  );
}

function MotulOptions({ catalog }: { catalog: MotulOilLookup }) {
  return (
    <section className="motul-options" aria-label="Opções de óleo da Motul">
      <h4>Opções no Guia Motul Brasil</h4>
      {catalog.status === "found" ? (
        <>
          <p>{catalog.vehicle}</p>
          <ul>
            {catalog.products.map(product => (
              <li key={product.url}><a href={product.url} target="_blank" rel="noreferrer">{product.name}</a></li>
            ))}
          </ul>
        </>
      ) : <p>{catalog.message}</p>}
      <a href={catalog.url} target="_blank" rel="noreferrer">
        {catalog.status === "found" ? "Abrir recomendação na Motul" : "Consultar Guia Motul Brasil"}
      </a>
    </section>
  );
}

function Empty({icon,title,text}:{icon:string;title:string;text:string}) { return <div className="empty"><span>{icon}</span><strong>{title}</strong><p>{text}</p></div>; }
function SectionIntro({eyebrow,title,text,button,onClick}:{eyebrow:string;title:string;text:string;button?:string;onClick?:()=>void}) { return <div className="section-intro"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2><p>{text}</p></div>{button&&<button className="primary-button" onClick={onClick}>{button}</button>}</div>; }
