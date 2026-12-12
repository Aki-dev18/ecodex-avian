import { useState, useRef, useEffect } from 'react';
import L from 'leaflet';

const DEFAULT_CENTER = [4.7706, 100.9415]; // Fallback if GPS is blocked

function MapView() {
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [drawerHeight, setDrawerHeight] = useState(240); // Default height in px
  const [isDragging, setIsDragging] = useState(false);
  const [userCoords, setUserCoords] = useState(null);
  const [locating, setLocating] = useState(false);

  const dragStartY = useRef(0);
  const dragStartHeight = useRef(240);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const userMarkerRef = useRef(null);
  const watchIdRef = useRef(null);
  const hasInitialCenterRef = useRef(false);

  // Custom pushpin icon matching your Canva design
  const createPinIcon = () =>
    L.divIcon({
      className: 'custom-user-pin',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-6px);">
          <div style="width:22px;height:22px;border-radius:50%;background:#ef4444;border:3px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.35);"></div>
          <div style="width:3px;height:14px;background:#38bdf8;border-radius:0 0 2px 2px;"></div>
        </div>
      `,
      iconSize: [24, 38],
      iconAnchor: [12, 36],
    });

  // Update pin position; only move camera if explicitly requested (initial open or recenter click)
  const updatePinPosition = (mapInstance, coords, shouldCenter = false, animate = true) => {
    if (!mapInstance) return;

    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker(coords, { icon: createPinIcon() }).addTo(mapInstance);
    } else {
      userMarkerRef.current.setLatLng(coords);
    }

    if (shouldCenter) {
      if (animate) {
        mapInstance.flyTo(coords, 16, { duration: 0.8 });
      } else {
        mapInstance.setView(coords, 16);
      }
    }
  };

  // Manual recenter button handler
  const handleRecenter = () => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userCoords) {
      updatePinPosition(map, userCoords, true, true);
    }

    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = [pos.coords.latitude, pos.coords.longitude];
        setUserCoords(coords);
        updatePinPosition(map, coords, true, true);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Initialize Leaflet map and continuous live GPS watcher when overlay opens
  useEffect(() => {
    if (!isMapOpen || !mapContainerRef.current || mapInstanceRef.current) return;

    hasInitialCenterRef.current = false;

    const map = L.map(mapContainerRef.current, {
      center: userCoords || DEFAULT_CENTER,
      zoom: 16,
      zoomControl: true, // Built-in + and - zoom buttons
    });

    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19,
      }
    ).addTo(map);

    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);

    // Place initial pin immediately so it's never missing even if storm delays GPS
    updatePinPosition(map, userCoords || DEFAULT_CENTER, true, false);

    // Continuously watch user movement while the map is open
    if (navigator.geolocation) {
      setLocating(true);
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const coords = [pos.coords.latitude, pos.coords.longitude];
          setUserCoords(coords);
          setLocating(false);

          // Center camera on the first live GPS fix, then let the pin glide freely as user walks
          const shouldCenter = !hasInitialCenterRef.current;
          hasInitialCenterRef.current = true;
          updatePinPosition(map, coords, shouldCenter, true);
        },
        () => {
          setLocating(false);
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
        }
      );
    }

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      map.remove();
      mapInstanceRef.current = null;
      userMarkerRef.current = null;
    };
  }, [isMapOpen]);

  const handlePointerDown = (e) => {
    setIsDragging(true);
    dragStartY.current = e.clientY;
    dragStartHeight.current = drawerHeight;

    const handlePointerMove = (moveEvent) => {
      // Moving mouse UP decreases clientY, which INCREASES drawer height
      const deltaY = dragStartY.current - moveEvent.clientY;
      const maxHeight = window.innerHeight * 0.8;
      const minHeight = 48; // Keeps the green pill bar visible at the bottom

      const newHeight = Math.min(
        maxHeight,
        Math.max(minHeight, dragStartHeight.current + deltaY)
      );
      setDrawerHeight(newHeight);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  return (
    <>
      {/* Full-Screen Map Overlay */}
      {isMapOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: '#e2e8f0',
            zIndex: 100,
          }}
        >
          {/* Fullscreen Interactive Leaflet Map Canvas */}
          <div
            ref={mapContainerRef}
            style={{
              width: '100%',
              height: '100%',
            }}
          />

          {/* Draggable Bottom Sheet Drawer */}
          <div
            style={{
              position: 'fixed',
              left: 0,
              right: 0,
              bottom: 0,
              height: `${drawerHeight}px`,
              backgroundColor: '#cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 -4px 16px rgba(0, 0, 0, 0.12)',
              transition: isDragging ? 'none' : 'height 0.2s ease',
              userSelect: 'none',
              zIndex: 1000,
            }}
          >
            {/* Light-Green Drag Handle Bar (Matches your Canva mockup) */}
            <div
              onPointerDown={handlePointerDown}
              style={{
                height: '44px',
                backgroundColor: '#a7e888',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'ns-resize',
                touchAction: 'none',
                flexShrink: 0,
              }}
              title="Drag up or down"
            >
              {/* White Pill Handle */}
              <div
                style={{
                  width: '120px',
                  height: '10px',
                  backgroundColor: '#ffffff',
                  borderRadius: '999px',
                }}
              />
            </div>

            {/* Empty Drawer Body (Ready for State/City accordions next time) */}
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#475569',
                fontSize: '14px',
              }}
            >
              Scanned Locations Drawer (Coming next)
            </div>
          </div>
        </div>
      )}

      {/* Morphing Compass Button: Bottom-Right (closed) -> Top-Right (open) */}
      <button
        onClick={() => setIsMapOpen(!isMapOpen)}
        aria-label="Toggle Map"
        style={{
          position: 'fixed',
          right: '24px',
          bottom: isMapOpen ? 'calc(100dvh - 88px)' : '24px',
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          backgroundColor: '#68d354',
          border: 'none',
          fontSize: '36px',
          lineHeight: 1,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 6px 16px rgba(0, 0, 0, 0.2)',
          transition: 'bottom 0.4s cubic-bezier(0.22, 1, 0.36, 1), transform 0.4s ease',
          transform: isMapOpen ? 'rotate(360deg)' : 'rotate(0deg)',
          zIndex: 1100,
        }}
      >
        🧭
      </button>

      {/* Light-Green Recenter Pin Button (Directly underneath the compass when open) */}
      {isMapOpen && (
        <button
          onClick={handleRecenter}
          aria-label="Recenter on my location"
          title="Recenter on my location"
          style={{
            position: 'fixed',
            right: '28px',
            top: '104px',
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            backgroundColor: '#a7e888',
            border: 'none',
            fontSize: '28px',
            lineHeight: 1,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(0, 0, 0, 0.18)',
            transform: locating ? 'scale(0.92)' : 'scale(1)',
            transition: 'transform 0.2s ease',
            zIndex: 1100,
          }}
        >
          📍
        </button>
      )}
    </>
  );
}

export default MapView;