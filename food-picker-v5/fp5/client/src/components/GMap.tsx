/// <reference types="@types/google.maps" />
import { useEffect, useRef, useState } from "react";
import type { Place } from "@shared/types";
import { money } from "@/lib/util";

const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
const MAP_ID = (import.meta.env.VITE_GOOGLE_MAP_ID as string | undefined) || "DEMO_MAP_ID";

let loader: Promise<void> | null = null;
function loadGoogle() {
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    (window as any).__gmReady = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&v=weekly&libraries=marker&language=zh-TW&loading=async&callback=__gmReady`;
    s.async = true;
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return loader;
}

interface Props { center: { lat: number; lng: number }; places: Place[]; budget?: number | null; currency: string; selected?: Place | null; onSelect?: (p: Place) => void; className?: string }

// Google 地圖：有 VITE_GOOGLE_MAPS_API_KEY → 完整互動地圖（每間店都有標記）；沒有 → Google 地圖內嵌畫面
export function GMap(props: Props) {
  return KEY ? <InteractiveMap {...props} /> : <EmbedMap {...props} />;
}

function EmbedMap({ center, selected, className }: Props) {
  const q = selected ? `${selected.name} ${selected.lat},${selected.lng}` : `restaurants near ${center.lat},${center.lng}`;
  return (
    <iframe title="Google Map" className={className} style={{ border: 0, filter: "invert(0.9) hue-rotate(180deg) saturate(0.9)" }} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
      src={`https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${selected ? 17 : 15}&hl=zh-TW&output=embed`} />
  );
}

function InteractiveMap({ center, places, budget, currency, selected, onSelect, className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const markers = useRef<Map<string, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const me = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState(false);

  useEffect(() => {
    loadGoogle().then(() => {
      if (!el.current) return;
      map.current = new google.maps.Map(el.current, {
        center, zoom: 16, mapId: MAP_ID, disableDefaultUI: true, zoomControl: false, gestureHandling: "greedy", clickableIcons: false,
        colorScheme: "DARK" as any,
      });
      setReady(true);
    }).catch(() => setErr(true));
  }, []); // eslint-disable-line

  // 使用者位置（藍點）
  useEffect(() => {
    if (!ready || !map.current) return;
    if (!me.current) {
      const d = document.createElement("div");
      d.innerHTML = `<div style="position:relative;width:22px;height:22px"><span style="position:absolute;inset:-14px;border-radius:50%;background:rgba(10,132,255,.25);animation:ping 2s cubic-bezier(0,0,.2,1) infinite"></span><span style="position:absolute;inset:0;border-radius:50%;background:#0a84ff;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5)"></span></div>`;
      me.current = new google.maps.marker.AdvancedMarkerElement({ map: map.current, position: center, content: d, zIndex: 999 });
    } else me.current.position = center;
  }, [ready, center.lat, center.lng]); // eslint-disable-line

  // 餐廳標記
  useEffect(() => {
    if (!ready || !map.current) return;
    const keep = new Set(places.map(p => p.id));
    for (const [id, m] of markers.current) if (!keep.has(id)) { m.map = null; markers.current.delete(id); }
    for (const p of places) {
      const ok = budget == null || p.price <= budget;
      const sel = selected?.id === p.id;
      const html = `<div style="transform:translateY(-4px);display:flex;flex-direction:column;align-items:center">
        <div style="padding:${sel ? "5px 9px" : "3px 7px"};border-radius:999px;font:700 ${sel ? 14 : 11}px -apple-system,sans-serif;white-space:nowrap;background:${sel ? "#ffd60a" : ok ? "#1c1c1e" : "#3a1a1a"};color:${sel ? "#000" : ok ? "#64d2ff" : "#ff453a"};border:1.5px solid ${sel ? "#fff" : ok ? "#64d2ff88" : "#ff453a66"};box-shadow:0 3px 10px rgba(0,0,0,.5)">${sel ? p.name + " · " : ""}${money(p.price, currency)}</div>
        <div style="width:2px;height:6px;background:${sel ? "#ffd60a" : "#64d2ff88"}"></div></div>`;
      let m = markers.current.get(p.id);
      if (!m) {
        const d = document.createElement("div"); d.innerHTML = html;
        m = new google.maps.marker.AdvancedMarkerElement({ map: map.current, position: { lat: p.lat, lng: p.lng }, content: d, title: p.name });
        m.addListener("click", () => onSelect?.(p));
        markers.current.set(p.id, m);
      } else (m.content as HTMLElement).innerHTML = html;
      m.zIndex = sel ? 1000 : ok ? 10 : 1;
    }
  }, [ready, places, budget, selected, currency, onSelect]);

  useEffect(() => { if (ready && selected) map.current?.panTo({ lat: selected.lat, lng: selected.lng }); }, [ready, selected]);

  if (err) return <EmbedMap center={center} places={places} currency={currency} selected={selected} className={className} />;
  return <div ref={el} className={className} />;
}
