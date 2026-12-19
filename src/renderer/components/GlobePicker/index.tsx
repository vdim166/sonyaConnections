import { useEffect, useRef } from 'react';
import './styles.css';
import maplibregl from 'maplibre-gl/dist/maplibre-gl-csp';

const workerUrl = new URL(
  '../../../../node_modules/maplibre-gl/dist/maplibre-gl-csp-worker.js',
  import.meta.url,
);
maplibregl.setWorkerUrl(workerUrl.toString());

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

type GlobePickerType = {
  updateCoords: (lng: number, lat: number) => void;
  coords?: { lng: string; lang: string };
};

export const GlobePicker = ({ updateCoords, coords }: GlobePickerType) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);

  const placeMarker = (lng: number, lat: number) => {
    const map = mapRef.current;
    if (!map) return;
    if (!markerRef.current) {
      markerRef.current = new maplibregl.Marker({ color: '#e4572e' })
        .setLngLat([lng, lat])
        .addTo(map);
    } else {
      markerRef.current.setLngLat([lng, lat]);
    }
  };

  // 1. Создание карты — должно идти ПЕРВЫМ эффектом
  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: STYLE_URL,
      center: [30, 30],
      zoom: 1.5,
      attributionControl: { compact: true },
    });
    mapRef.current = map;

    map.on('style.load', () => {
      map.setProjection({ type: 'globe' });
    });

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      'top-right',
    );

    map.on('click', (e: any) => {
      const lng = ((((e.lngLat.lng + 180) % 360) + 360) % 360) - 180;
      placeMarker(lng, e.lngLat.lat);
      updateCoords(lng, e.lngLat.lat);
    });

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Реакция на внешние координаты — ПОСЛЕ создания карты
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !coords) return;

    const lng = parseFloat(coords.lng.replace(',', '.'));
    const lat = parseFloat(coords.lang.replace(',', '.'));
    if (
      !Number.isFinite(lng) ||
      !Number.isFinite(lat) ||
      Math.abs(lng) > 180 ||
      Math.abs(lat) > 90
    ) {
      return;
    }

    // Если маркер уже здесь (например, после клика по карте) — не летим
    const current = markerRef.current?.getLngLat();
    const alreadyThere =
      current &&
      Math.abs(current.lng - lng) < 1e-4 &&
      Math.abs(current.lat - lat) < 1e-4;

    placeMarker(lng, lat);

    if (!alreadyThere) {
      map.flyTo({
        center: [lng, lat],
        zoom: Math.max(map.getZoom(), 8),
        speed: 1.2,
      });
    }
    // Зависим от значений, а не от объекта, чтобы не срабатывать на каждый рендер родителя
  }, [coords?.lng, coords?.lang]);

  return (
    <div className="globe-app">
      <div ref={containerRef} className="map" />
    </div>
  );
};
