import { useState, useRef, useEffect, useMemo } from 'react';
import L from 'leaflet';

const DEFAULT_CENTER = [4.7706, 100.9415]; // Fallback if GPS is blocked
const API_BASE_URL = '';

function MapView() {
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [drawerHeight, setDrawerHeight] = useState(240); // Default height in px
  const [isDragging, setIsDragging] = useState(false);
  const [userCoords, setUserCoords] = useState(null);
  const [locating, setLocating] = useState(false);

  // Live MySQL Sightings & Accordion state
  const [sightings, setSightings] = useState([]);
  const [loadingSightings, setLoadingSightings] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [expandedStates, setExpandedStates] = useState({ Penang: true });
  const [expandedCities, setExpandedCities] = useState({ 'Penang-Gelugor': true });
  const [selectedSighting, setSelectedSighting] = useState(null);

  const dragStartY = useRef(0);
  const dragStartHeight = useRef(240);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const userMarkerRef = useRef(null);
  const birdMarkerRef = useRef(null);
  const watchIdRef = useRef(null);
  const hasInitialCenterRef = useRef(false);

  // Fetch real sightings from Express + MySQL whenever the map opens
  useEffect(() => {
    if (!isMapOpen) return;

    let isCancelled = false;
    setLoadingSightings(true);
    setFetchError(null);

    fetch(`${API_BASE_URL}/api/sightings`)
      .then((res) => {
        if (!res.ok) throw new Error(`Server responded with ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (isCancelled) return;
        setSightings(data);
        setLoadingSightings(false);
      })
      .catch((err) => {
        if (isCancelled) return;
        console.error('Failed to fetch sightings:', err);
        setFetchError('Could not load sightings. Make sure server/index.js is running.');
        setLoadingSightings(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [isMapOpen]);

  // Group flat SQL rows into { [state]: { [city]: [sighting, ...] } }
  const groupedLocations = useMemo(() => {
    const groups = {};
    sightings.forEach((item) => {
      const st = item.state || 'Unknown State';
      const ct = item.city || 'Unknown City';
      if (!groups[st]) groups[st] = {};
      if (!groups[st][ct]) groups[st][ct] = [];
      groups[st][ct].push(item);
    });
    return groups;
  }, [sightings]);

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

  // Distinct green/gold bird marker icon (rendered ONLY when a record is selected)
  const createBirdPinIcon = () =>
    L.divIcon({
      className: 'custom-bird-pin',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-8px);">
          <div style="width:32px;height:32px;border-radius:50%;background:#2d6a4f;border:3px solid #facc15;box-shadow:0 4px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;font-size:16px;">
            🐦
          </div>
          <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #2d6a4f;margin-top:-1px;"></div>
        </div>
      `,
      iconSize: [32, 42],
      iconAnchor: [16, 40],
      popupAnchor: [0, -38],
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

  // Render or clear the single on-demand bird sighting pin
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (birdMarkerRef.current) {
      birdMarkerRef.current.remove();
      birdMarkerRef.current = null;
    }

    if (!selectedSighting) return;

    const coords = [Number(selectedSighting.latitude), Number(selectedSighting.longitude)];
    const marker = L.marker(coords, { icon: createBirdPinIcon() }).addTo(map);

    marker
      .bindPopup(
        `
        <div style="font-family:sans-serif;min-width:150px;">
          <strong style="font-size:14px;color:#1b4332;">${selectedSighting.common_name}</strong><br/>
          <em style="font-size:12px;color:#52796f;">${selectedSighting.scientific_name}</em><br/>
          <div style="margin-top:6px;font-size:12px;color:#334155;">
            📍 ${selectedSighting.city}, ${selectedSighting.state}<br/>
            🎯 Confidence: <strong>${selectedSighting.confidence_score}%</strong>
          </div>
        </div>
      `
      )
      .openPopup();

    birdMarkerRef.current = marker;
    map.flyTo(coords, 16, { duration: 0.8 });
  }, [selectedSighting, isMapOpen]);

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
      birdMarkerRef.current = null;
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

  const toggleState = (stateName) => {
    setExpandedStates((prev) => ({ ...prev, [stateName]: !prev[stateName] }));
  };

  const toggleCity = (stateName, cityName) => {
    const key = `${stateName}-${cityName}`;
    setExpandedCities((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectSighting = (sighting) => {
    if (selectedSighting?.sighting_id === sighting.sighting_id) {
      // Tapping the same record again clears the pin
      setSelectedSighting(null);
      return;
    }
    setSelectedSighting(sighting);
    // Lower drawer slightly so the user can clearly see the dropped bird pin on the map
    if (drawerHeight > 220) {
      setDrawerHeight(180);
    }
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

            {/* Scrollable State -> City -> Sightings Accordion List */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '12px 16px 24px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              {/* Header row with optional Clear Pin button */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0 2px',
                }}
              >
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#334155' }}>
                  SCANNED LOCATIONS ({sightings.length})
                </span>
                {selectedSighting && (
                  <button
                    onClick={() => setSelectedSighting(null)}
                    style={{
                      backgroundColor: '#ef4444',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '999px',
                      padding: '4px 10px',
                      fontSize: '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                    }}
                  >
                    ✕ Clear Pin
                  </button>
                )}
              </div>

              {loadingSightings && (
                <div style={{ textAlign: 'center', color: '#475569', fontSize: '13px', padding: '12px' }}>
                  Loading sightings from MySQL...
                </div>
              )}

              {fetchError && (
                <div
                  style={{
                    backgroundColor: '#fee2e2',
                    color: '#991b1b',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                  }}
                >
                  {fetchError}
                </div>
              )}

              {!loadingSightings && !fetchError && sightings.length === 0 && (
                <div style={{ textAlign: 'center', color: '#475569', fontSize: '13px', padding: '12px' }}>
                  No bird sightings recorded yet.
                </div>
              )}

              {Object.entries(groupedLocations).map(([stateName, cities]) => {
                const isStateOpen = !!expandedStates[stateName];
                const stateCount = Object.values(cities).reduce(
                  (sum, list) => sum + list.length,
                  0
                );

                return (
                  <div
                    key={stateName}
                    style={{
                      borderRadius: '10px',
                      overflow: 'hidden',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
                    }}
                  >
                    {/* Dark-Green State Accordion Header */}
                    <button
                      onClick={() => toggleState(stateName)}
                      style={{
                        width: '100%',
                        backgroundColor: '#2d6a4f',
                        color: '#ffffff',
                        border: 'none',
                        padding: '12px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontWeight: '700',
                        fontSize: '15px',
                        cursor: 'pointer',
                      }}
                    >
                      <span>{stateName}</span>
                      <span style={{ fontSize: '13px', opacity: 0.9 }}>
                        {stateCount} {stateCount === 1 ? 'sighting' : 'sightings'}{' '}
                        {isStateOpen ? '▲' : '▼'}
                      </span>
                    </button>

                    {/* Cities inside State */}
                    {isStateOpen && (
                      <div
                        style={{
                          backgroundColor: '#e2e8f0',
                          padding: '8px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px',
                        }}
                      >
                        {Object.entries(cities).map(([cityName, records]) => {
                          const cityKey = `${stateName}-${cityName}`;
                          const isCityOpen = !!expandedCities[cityKey];

                          return (
                            <div
                              key={cityKey}
                              style={{
                                borderRadius: '8px',
                                overflow: 'hidden',
                                backgroundColor: '#ffffff',
                              }}
                            >
                              {/* City Sub-Header */}
                              <button
                                onClick={() => toggleCity(stateName, cityName)}
                                style={{
                                  width: '100%',
                                  backgroundColor: '#95d5b2',
                                  color: '#1b4332',
                                  border: 'none',
                                  padding: '9px 12px',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  fontWeight: '600',
                                  fontSize: '14px',
                                  cursor: 'pointer',
                                }}
                              >
                                <span>{cityName}</span>
                                <span style={{ fontSize: '12px' }}>
                                  ({records.length}) {isCityOpen ? '▲' : '▼'}
                                </span>
                              </button>

                              {/* Individual Bird Sighting Records */}
                              {isCityOpen && (
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                  }}
                                >
                                  {records.map((rec) => {
                                    const isSelected =
                                      selectedSighting?.sighting_id === rec.sighting_id;

                                    return (
                                      <button
                                        key={rec.sighting_id}
                                        onClick={() => handleSelectSighting(rec)}
                                        style={{
                                          width: '100%',
                                          textAlign: 'left',
                                          padding: '10px 12px',
                                          border: 'none',
                                          borderBottom: '1px solid #f1f5f9',
                                          backgroundColor: isSelected ? '#fef9c3' : '#ffffff',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                        }}
                                      >
                                        <div>
                                          <div
                                            style={{
                                              fontWeight: '700',
                                              fontSize: '13.5px',
                                              color: '#1e293b',
                                            }}
                                          >
                                            {isSelected ? '📍 ' : '🐦 '}
                                            {rec.common_name}
                                          </div>
                                          <div
                                            style={{
                                              fontSize: '11.5px',
                                              color: '#64748b',
                                              fontStyle: 'italic',
                                            }}
                                          >
                                            {rec.scientific_name} • {rec.observed_at.split(' ')[0]}
                                          </div>
                                        </div>
                                        <span
                                          style={{
                                            fontSize: '12px',
                                            fontWeight: '700',
                                            color: '#2d6a4f',
                                            backgroundColor: '#d8f3dc',
                                            padding: '3px 8px',
                                            borderRadius: '999px',
                                          }}
                                        >
                                          {rec.confidence_score}%
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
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