"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth/client";

type Vehicle = { nickname:string; plate:string; brand:string; model:string; year:number|string|null; mileage:number; photo:string };
type Maintenance = { id:string; title:string; date:string; mileage:number; category:string; cost:number; notes:string; done:boolean };
type Part = { id:string; name:string; url:string; price:number; store:string; image:string; notes:string; price_source:string };
type DashboardData = { vehicle:Vehicle; maintenance:Maintenance[]; parts:Part[] };

const emptyData: DashboardData = { vehicle:{nickname:"",plate:"",brand:"",model:"",year:"",mileage:0,photo:""}, maintenance:[], parts:[] };
const money = (value:number) => Number(value||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const number = (value:number) => Number(value||0).toLocaleString("pt-BR");
const dateLabel = (value:string) => new Date(`${value.slice(0,10)}T12:00:00`).toLocaleDateString("pt-BR",{day:"2-digit",month:"short"});

async function api(url:string, options?:RequestInit) {
  const response = await fetch(url,{...options,headers:{"content-type":"application/json",...(options?.headers||{})}});
  const body = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(body.error || "Não foi possível concluir a ação");
  return body;
}

export default function DashboardPage() {
  const [data,setData] = useState<DashboardData>(emptyData);
  const [view,setView] = useState("inicio");
  const [loading,setLoading] = useState(true);
  const [modal,setModal] = useState<"maintenance"|"part"|null>(null);
  const [toast,setToast] = useState("");
  const [priceStatus,setPriceStatus] = useState("");
  const [maintenanceForm,setMaintenanceForm] = useState({title:"",date:new Date(Date.now()+7*86400000).toISOString().slice(0,10),mileage:"",category:"Motor",cost:"",notes:""});
  const [partForm,setPartForm] = useState({name:"",url:"",price:"",store:"",image:"",notes:"",priceSource:"manual"});

  async function reload() {
    try { setData(await api("/api/dashboard")); }
    catch (error) { notify(error instanceof Error ? error.message : "Falha ao carregar"); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ reload(); },[]);
  function notify(message:string) { setToast(message); window.setTimeout(()=>setToast(""),2600); }

  const pending = useMemo(()=>data.maintenance.filter(item=>!item.done).sort((a,b)=>a.date.localeCompare(b.date)),[data.maintenance]);
  const next = pending[0];
  const partsTotal = data.parts.reduce((sum,item)=>sum+Number(item.price||0),0);
  const carName = data.vehicle.nickname || [data.vehicle.brand,data.vehicle.model].filter(Boolean).join(" ") || "Seu carro merece cuidado.";

  async function saveVehicle(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try { await api("/api/vehicle",{method:"PUT",body:JSON.stringify(data.vehicle)}); notify("Dados do carro salvos"); }
    catch(error){ notify(error instanceof Error ? error.message : "Falha ao salvar"); }
  }
  async function addMaintenance(event:FormEvent) {
    event.preventDefault();
    try {
      await api("/api/maintenance",{method:"POST",body:JSON.stringify({...maintenanceForm,cost:Number(maintenanceForm.cost.replace(",","."))||0})});
      setModal(null); setMaintenanceForm({...maintenanceForm,title:"",mileage:"",cost:"",notes:""}); await reload(); notify("Manutenção planejada");
    } catch(error){ notify(error instanceof Error ? error.message : "Falha ao salvar"); }
  }
  async function toggleMaintenance(item:Maintenance) {
    await api("/api/maintenance",{method:"PATCH",body:JSON.stringify({id:item.id,done:!item.done})}); await reload();
  }
  async function deleteMaintenance(id:string) {
    if(!confirm("Excluir esta manutenção?")) return;
    await api("/api/maintenance",{method:"DELETE",body:JSON.stringify({id})}); await reload(); notify("Manutenção excluída");
  }
  async function addPart(event:FormEvent) {
    event.preventDefault();
    try {
      await api("/api/parts",{method:"POST",body:JSON.stringify({...partForm,price:Number(partForm.price.replace(",","."))||0})});
      setModal(null); setPartForm({name:"",url:"",price:"",store:"",image:"",notes:"",priceSource:"manual"}); setPriceStatus(""); await reload(); notify("Peça salva");
    } catch(error){ notify(error instanceof Error ? error.message : "Falha ao salvar"); }
  }
  async function deletePart(id:string) {
    if(!confirm("Excluir esta peça?")) return;
    await api("/api/parts",{method:"DELETE",body:JSON.stringify({id})}); await reload(); notify("Peça excluída");
  }
  async function lookupProduct(url=partForm.url) {
    if(!/^https?:\/\//i.test(url)) return;
    setPriceStatus("Buscando informações na loja...");
    try {
      const preview = await api("/api/product-preview",{method:"POST",body:JSON.stringify({url})});
      setPartForm(current=>({...current,name:preview.name||current.name,price:preview.price?String(preview.price).replace(".",","):current.price,store:preview.store||current.store,image:preview.image||current.image,priceSource:preview.price?"automatic":"manual"}));
      setPriceStatus(preview.price ? "Preço encontrado automaticamente." : "Produto encontrado, mas a loja não publicou o preço.");
    } catch { setPriceStatus("A loja bloqueou a consulta. Você pode preencher o preço manualmente."); }
  }
  useEffect(()=>{
    if(modal!=="part" || !/^https?:\/\//i.test(partForm.url)) return;
    const timer=window.setTimeout(()=>lookupProduct(partForm.url),900); return ()=>window.clearTimeout(timer);
  },[partForm.url,modal]);

  function photoChange(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0]; if(!file) return;
    const reader=new FileReader(); reader.onload=()=>{
      const image=new Image(); image.onload=()=>{
        const max=1000, scale=Math.min(1,max/Math.max(image.width,image.height)); const canvas=document.createElement("canvas");
        canvas.width=Math.round(image.width*scale); canvas.height=Math.round(image.height*scale); canvas.getContext("2d")?.drawImage(image,0,0,canvas.width,canvas.height);
        setData(current=>({...current,vehicle:{...current.vehicle,photo:canvas.toDataURL("image/jpeg",.75)}}));
      }; image.src=String(reader.result);
    }; reader.readAsDataURL(file);
  }

  if(loading) return <main className="loading-screen"><span className="loader"/>Carregando sua garagem...</main>;

  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand dashboard-brand" onClick={()=>setView("inicio")}><span className="brand-icon">▤</span><span>Meu Carro<br/><b>em Dia</b></span></button>
      <nav>{[["inicio","⌂","Visão geral"],["manutencoes","⌁","Manutenções"],["pecas","◇","Peças salvas"],["garagem","▧","Minha garagem"]].map(([id,icon,label])=><button key={id} className={view===id?"active":""} onClick={()=>setView(id)}><span>{icon}</span>{label}</button>)}</nav>
      <div className="secure-note"><strong>✓ Seus dados estão seguros</strong><small>Sincronizados com sua conta.</small></div>
      <button className="signout" onClick={async()=>{await authClient.signOut();location.href="/"}}>Sair da conta</button>
    </aside>
    <main className="main-content">
      <header className="topbar"><div><p className="eyebrow">{new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"}).toUpperCase()}</p><h1>{view==="inicio"?"Olá! Vamos cuidar do seu carro?":view==="manutencoes"?"Seu plano de cuidados":view==="pecas"?"Sua lista de peças":"Tudo sobre o seu carro"}</h1></div><span className="cloud-badge">● Sincronizado</span></header>

      {view==="inicio"&&<>
        <section className="hero-card"><div><span className="pill">● {pending.length?`${pending.length} serviço${pending.length>1?"s":""} planejado${pending.length>1?"s":""}`:"Tudo em dia"}</span><h2>{carName}</h2><p>{[data.vehicle.brand&&data.vehicle.model?`${data.vehicle.brand} ${data.vehicle.model}`:"",data.vehicle.year,data.vehicle.mileage?`${number(data.vehicle.mileage)} km`:""].filter(Boolean).join(" • ")||"Adicione os dados do seu veículo e acompanhe o que precisa ser feito."}</p><div className="hero-actions"><button className="primary-button" onClick={()=>setModal("maintenance")}>+ Planejar manutenção</button><button className="ghost-button" onClick={()=>setView("garagem")}>Editar meu carro</button></div></div><div className="hero-car">{data.vehicle.photo?<img src={data.vehicle.photo} alt="Seu carro"/>:<span>▰</span>}<small>{data.vehicle.plate||"SEU CARRO"}</small></div></section>
        <div className="stats"><article><span>⌁</span><div><small>Próxima manutenção</small><strong>{next?dateLabel(next.date):"Nenhuma"}</strong><p>{next?.title||"Planeje o primeiro serviço"}</p></div></article><article><span>✓</span><div><small>Serviços concluídos</small><strong>{data.maintenance.filter(i=>i.done).length}</strong><p>no seu histórico</p></div></article><article><span>◇</span><div><small>Peças salvas</small><strong>{data.parts.length}</strong><p>{money(partsTotal)} na lista</p></div></article></div>
        <div className="dashboard-columns"><section className="panel"><div className="section-head"><div><p className="eyebrow">AGENDA</p><h3>Próximas manutenções</h3></div><button onClick={()=>setView("manutencoes")}>Ver todas</button></div>{pending.length?<div className="upcoming-list">{pending.slice(0,3).map(item=><div className="upcoming" key={item.id}><time>{dateLabel(item.date)}</time><div><strong>{item.title}</strong><small>{item.mileage?`${number(item.mileage)} km`:"Sem quilometragem"}{item.cost?` • ${money(item.cost)}`:""}</small></div><span>{item.category}</span></div>)}</div>:<Empty icon="⌁" title="Nenhuma manutenção planejada" text="Adicione o próximo serviço para começar."/>}</section><section className="panel mileage-card"><p className="eyebrow">ODÔMETRO</p><h3>Quilometragem atual</h3><strong>{number(data.vehicle.mileage)} <small>km</small></strong><p>Atualize em “Minha garagem” para manter os alertas precisos.</p><button className="dark-button" onClick={()=>setView("garagem")}>Atualizar quilometragem</button></section></div>
      </>}

      {view==="manutencoes"&&<section><SectionIntro eyebrow="SEU PLANO DE CUIDADOS" title="Manutenções" text="Organize os próximos serviços e mantenha um histórico do que já foi feito." button="+ Nova manutenção" onClick={()=>setModal("maintenance")}/><div className="item-list">{data.maintenance.length?data.maintenance.map(item=><article className={`maintenance-item ${item.done?"done":""}`} key={item.id}><button className="check" onClick={()=>toggleMaintenance(item)}>{item.done?"✓":""}</button><div><strong>{item.title}</strong><p>{dateLabel(item.date)} • {item.category}{item.mileage?` • ${number(item.mileage)} km`:""}{item.cost?` • ${money(item.cost)}`:""}</p>{item.notes&&<small>{item.notes}</small>}</div><button className="delete-button" onClick={()=>deleteMaintenance(item.id)}>×</button></article>):<Empty icon="⌁" title="Nada por aqui ainda" text="Crie sua primeira manutenção planejada."/>}</div></section>}

      {view==="pecas"&&<section><SectionIntro eyebrow="LISTA DE DESEJOS" title="Peças salvas" text="Cole o link de uma peça e tentaremos buscar produto e preço automaticamente." button="+ Salvar peça" onClick={()=>setModal("part")}/><div className="parts-total"><span>Valor estimado da lista</span><strong>{money(partsTotal)}</strong></div><div className="parts-grid">{data.parts.length?data.parts.map(item=><article className="part-card" key={item.id}>{item.image?<img src={item.image} alt=""/>:<span className="part-placeholder">◇</span>}<button className="delete-button" onClick={()=>deletePart(item.id)}>×</button><h3>{item.name}</h3><p>{item.store||"Loja não informada"}</p><strong>{item.price?money(item.price):"Preço não informado"}</strong>{item.price_source==="automatic"&&<small className="auto-tag">Preço encontrado automaticamente</small>}<a href={item.url} target="_blank" rel="noreferrer">Abrir link da peça</a></article>):<Empty icon="◇" title="Sua lista está vazia" text="Salve um link para comparar e comprar depois."/>}</div></section>}

      {view==="garagem"&&<section><SectionIntro eyebrow="MEU VEÍCULO" title="Minha garagem" text="Personalize seu painel com as informações e a foto do seu carro."/><div className="garage-grid"><section className="panel photo-panel"><div className="photo-preview">{data.vehicle.photo?<img src={data.vehicle.photo} alt="Foto do carro"/>:<div><span>▧</span><strong>Adicione uma foto</strong><small>JPG, PNG ou WEBP</small></div>}</div><label className="dark-button file-button">Escolher foto<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={photoChange}/></label>{data.vehicle.photo&&<button className="remove-photo" onClick={()=>setData(current=>({...current,vehicle:{...current.vehicle,photo:""}}))}>Remover foto</button>}</section><form className="panel vehicle-form" onSubmit={saveVehicle}><p className="eyebrow">DADOS DO CARRO</p><h3>Identificação</h3><div className="form-grid">{[["nickname","Apelido do carro","Meu Civic"],["plate","Placa","ABC1D23"],["brand","Marca","Honda"],["model","Modelo","Civic"],["year","Ano","2022"],["mileage","Quilometragem","45000"]].map(([key,label,placeholder])=><label key={key}>{label}<input type={["year","mileage"].includes(key)?"number":"text"} placeholder={placeholder} value={String(data.vehicle[key as keyof Vehicle]??"")} onChange={e=>setData(current=>({...current,vehicle:{...current.vehicle,[key]:["year","mileage"].includes(key)?Number(e.target.value):e.target.value}}))}/></label>)}</div><button className="primary-button">Salvar informações</button></form></div></section>}
    </main>

    <nav className="mobile-nav">{[["inicio","⌂","Início"],["manutencoes","⌁","Serviços"],["pecas","◇","Peças"],["garagem","▧","Garagem"]].map(([id,icon,label])=><button key={id} className={view===id?"active":""} onClick={()=>setView(id)}><span>{icon}</span>{label}</button>)}</nav>

    {modal==="maintenance"&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null)}}><form className="modal" onSubmit={addMaintenance}><div className="modal-head"><div><p className="eyebrow">NOVA TAREFA</p><h2>Planejar manutenção</h2></div><button type="button" onClick={()=>setModal(null)}>×</button></div><label>Serviço<input required placeholder="Ex.: Troca de óleo" value={maintenanceForm.title} onChange={e=>setMaintenanceForm({...maintenanceForm,title:e.target.value})}/></label><div className="form-grid"><label>Data prevista<input required type="date" value={maintenanceForm.date} onChange={e=>setMaintenanceForm({...maintenanceForm,date:e.target.value})}/></label><label>Quilometragem prevista<input type="number" placeholder="50000" value={maintenanceForm.mileage} onChange={e=>setMaintenanceForm({...maintenanceForm,mileage:e.target.value})}/></label><label>Categoria<select value={maintenanceForm.category} onChange={e=>setMaintenanceForm({...maintenanceForm,category:e.target.value})}>{["Motor","Freios","Pneus","Elétrica","Suspensão","Documentação","Outro"].map(x=><option key={x}>{x}</option>)}</select></label><label>Custo estimado<input inputMode="decimal" placeholder="350,00" value={maintenanceForm.cost} onChange={e=>setMaintenanceForm({...maintenanceForm,cost:e.target.value})}/></label></div><label>Observações<textarea rows={3} value={maintenanceForm.notes} onChange={e=>setMaintenanceForm({...maintenanceForm,notes:e.target.value})}/></label><div className="modal-actions"><button type="button" className="ghost-button" onClick={()=>setModal(null)}>Cancelar</button><button className="primary-button">Salvar manutenção</button></div></form></div>}

    {modal==="part"&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null)}}><form className="modal" onSubmit={addPart}><div className="modal-head"><div><p className="eyebrow">NOVA PEÇA</p><h2>Salvar peça</h2></div><button type="button" onClick={()=>setModal(null)}>×</button></div><label>Link da peça<input required type="url" placeholder="https://loja.com/produto" value={partForm.url} onChange={e=>{setPartForm({...partForm,url:e.target.value});setPriceStatus("")}}/></label>{priceStatus&&<p className={`lookup-status ${priceStatus.startsWith("Preço encontrado")?"success":""}`}>{priceStatus}</p>}<label>Nome da peça<input required placeholder="Ex.: Kit de pastilhas dianteiras" value={partForm.name} onChange={e=>setPartForm({...partForm,name:e.target.value})}/></label><div className="form-grid"><label>Preço<input inputMode="decimal" placeholder="189,90" value={partForm.price} onChange={e=>setPartForm({...partForm,price:e.target.value,priceSource:"manual"})}/></label><label>Loja<input placeholder="Nome da loja" value={partForm.store} onChange={e=>setPartForm({...partForm,store:e.target.value})}/></label></div><label>Observação<textarea rows={3} value={partForm.notes} onChange={e=>setPartForm({...partForm,notes:e.target.value})}/></label><button type="button" className="lookup-button" onClick={()=>lookupProduct()}>Buscar dados da loja novamente</button><div className="modal-actions"><button type="button" className="ghost-button" onClick={()=>setModal(null)}>Cancelar</button><button className="primary-button">Salvar peça</button></div></form></div>}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </div>;
}

function Empty({icon,title,text}:{icon:string;title:string;text:string}) { return <div className="empty"><span>{icon}</span><strong>{title}</strong><p>{text}</p></div>; }
function SectionIntro({eyebrow,title,text,button,onClick}:{eyebrow:string;title:string;text:string;button?:string;onClick?:()=>void}) { return <div className="section-intro"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2><p>{text}</p></div>{button&&<button className="primary-button" onClick={onClick}>{button}</button>}</div>; }
