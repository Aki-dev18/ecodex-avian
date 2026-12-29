//import react hooks, leaflet library, and auth context
import { useState, useRef, useEffect, useMemo } from 'react';
import L from 'leaflet';
import { useAuth } from '../context/AuthContext';

//set fallback coordinates if gps is blocked and base api path
const DEFAULT_CENTER = [4.7706, 100.9415];
const API_BASE_URL = '';
const RADIUS_OPTIONS_KM = [2, 5, 15, 25];

function MapView({ currentUserID: propUserId }) {
  //get logged-in user and jwt token from auth context
  const { user, token } = useAuth();
  const currentUserId = propUserId ?? user?.user_id ?? user?.id ?? null;

  //track map overlay, bottom drawer height, user gps states, and desktop viewport
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [drawerHeight, setDrawerHeight] = useState(240);
  const [isDragging, setIsDragging] = useState(false);
  const [userCoords, setUserCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  //track desktop breakpoint so buttons, icons, and drawer text scale cleanly on laptops
  const [isDesktop, setIsDesktop] = useState(() => window.innerWidth >= 768);

  //track fetched sightings, loading/error states, and accordion selections
  const [sightings, setSightings] = useState([]);
  const [loadingSightings, setLoadingSightings] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [expandedStates, setExpandedStates] = useState({ Penang: true });
  const [expandedCities, setExpandedCities] = useState({ 'Penang-Gelugor': true });
  const [selectedSighting, setSelectedSighting] = useState(null);
  //track which sighting photo is open in the preview popup modal
  const [photoModalSighting, setPhotoModalSighting] = useState(null);

  //track state-level bird info modal and per-state response cache
  const [stateInfoModal, setStateInfoModal] = useState(null);
  const [loadingStateInfo, setLoadingStateInfo] = useState(false);
  const [stateInfoError, setStateInfoError] = useState(null);
  const stateInfoCacheRef = useRef({});

  //track anonymous community radar sightings, visibility toggle, and scan radius
  const [communitySightings, setCommunitySightings] = useState([]);
  const [showCommunityRadar, setShowCommunityRadar] = useState(true);
  const [radarRadiusKm, setRadarRadiusKm] = useState(5);

  //store mutable references for drag tracking, map instance, markers, and gps watcher
  const dragStartY = useRef(0);
  const dragStartHeight = useRef(240);
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const userMarkerRef = useRef(null);
  const birdMarkerRef = useRef(null);
  const communityLayerRef = useRef(null);
  const radarCircleRef = useRef(null);
  const watchIdRef = useRef(null);
  const hasInitialCenterRef = useRef(false);

  //listen for window resize to keep desktop scaling responsive
  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  //clear selected pin, photo preview, and state info modal when switching accounts
  useEffect(() => {
    setSelectedSighting(null);
    setPhotoModalSighting(null);
    setStateInfoModal(null);
  }, [currentUserId]);

  //determine center coordinates for community radar radius filtering
  const radarAnchorCoords = useMemo(() => {
    if (userCoords) return userCoords;
    if (sightings.length > 0) {
      return [Number(sightings[0].latitude), Number(sightings[0].longitude)];
    }
    return DEFAULT_CENTER;
  }, [userCoords, sightings]);

  //fetch user-specific sightings from backend whenever map overlay opens or user changes
  useEffect(() => {
    if (!isMapOpen) return;

    if (!currentUserId) {
      setSightings([]);
      setSelectedSighting(null);
      return;
    }

    //prevent state updates if map closes before fetch finishes
    let isCancelled = false;
    setLoadingSightings(true);
    setFetchError(null);

    const url = `${API_BASE_URL}/api/sightings?user_id=${encodeURIComponent(currentUserId)}`;

    //request sightings list for current user via vite /api proxy
    fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Server responded with ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (isCancelled) return;
        //save fetched rows into state
        setSightings(data);
        setLoadingSightings(false);
      })
      .catch((err) => {
        if (isCancelled) return;
        //display error message if backend is unreachable
        console.error('Failed to fetch sightings:', err);
        setFetchError('Could not load sightings. Make sure server/index.js is running.');
        setLoadingSightings(false);
      });

    //cancel pending update when effect cleans up
    return () => {
      isCancelled = true;
    };
  }, [isMapOpen, currentUserId, token]);

  //fetch anonymous community sightings within selected radius around user anchor
  useEffect(() => {
    if (!isMapOpen || !showCommunityRadar) {
      setCommunitySightings([]);
      return;
    }

    if (!currentUserId) {
      setCommunitySightings([]);
      return;
    }

    let isCancelled = false;
    const [anchorLat, anchorLng] = radarAnchorCoords;
    const params = new URLSearchParams({
      user_id: String(currentUserId),
      lat: String(anchorLat),
      lng: String(anchorLng),
      radius_km: String(radarRadiusKm),
    });

    fetch(`${API_BASE_URL}/api/sightings/community?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Community radar error ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (isCancelled) return;
        setCommunitySightings(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (isCancelled) return;
        console.error('Failed to fetch community sightings:', err);
        setCommunitySightings([]);
      });

    return () => {
      isCancelled = true;
    };
  }, [isMapOpen, showCommunityRadar, currentUserId, token, radarAnchorCoords, radarRadiusKm]);

  //group flat sightings array by state and city for accordion list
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

  //create custom html marker icon for user location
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

  //create custom html marker icon for selected bird sighting
  const createBirdPinIcon = () =>
    L.divIcon({
      className: 'custom-bird-pin',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-8px);">
          <div style="width:32px;height:32px;border-radius:50%;background:#2e7d32;border:3px solid #facc15;box-shadow:0 4px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;font-size:16px;">
            🐦
          </div>
          <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #2e7d32;margin-top:-1px;"></div>
        </div>
      `,
      iconSize: [32, 42],
      iconAnchor: [16, 40],
      popupAnchor: [0, -38],
    });

  //create green radar marker icon for anonymous community sightings
  const createCommunityPinIcon = () =>
    L.divIcon({
      className: 'custom-community-pin',
      html: `
        <div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-6px);">
          <div style="width:28px;height:28px;border-radius:50%;background:#1b4332;border:2.5px dashed #a7e888;box-shadow:0 3px 10px rgba(27,67,50,0.45);display:flex;align-items:center;justify-content:center;font-size:14px;">
            📡
          </div>
          <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid #1b4332;margin-top:-1px;"></div>
        </div>
      `,
      iconSize: [28, 36],
      iconAnchor: [14, 34],
      popupAnchor: [0, -32],
    });

  //move user pin on map and optionally center camera
  const updatePinPosition = (mapInstance, coords, shouldCenter = false, animate = true) => {
    if (!mapInstance) return;

    //create marker if missing or update coordinates if already placed
    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker(coords, { icon: createPinIcon() }).addTo(mapInstance);
    } else {
      userMarkerRef.current.setLatLng(coords);
    }

    //pan camera smoothly or jump directly when centering is requested
    if (shouldCenter) {
      if (animate) {
        mapInstance.flyTo(coords, 16, { duration: 0.8 });
      } else {
        mapInstance.setView(coords, 16);
      }
    }
  };

  //render or remove bird pin whenever selected sighting changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    //remove existing bird pin before placing a new one
    if (birdMarkerRef.current) {
      birdMarkerRef.current.remove();
      birdMarkerRef.current = null;
    }

    if (!selectedSighting) return;

    //place new bird marker with info popup and fly to location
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

  //render green radar boundary circle and anonymous community pins on map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    //clear previous radar circle and community marker layer
    if (radarCircleRef.current) {
      radarCircleRef.current.remove();
      radarCircleRef.current = null;
    }
    if (communityLayerRef.current) {
      communityLayerRef.current.clearLayers();
    } else {
      communityLayerRef.current = L.layerGroup().addTo(map);
    }

    if (!showCommunityRadar) return;

    //draw dashed green circle matching the app theme around active scan center
    radarCircleRef.current = L.circle(radarAnchorCoords, {
      radius: radarRadiusKm * 1000,
      color: '#2e7d32',
      weight: 2,
      dashArray: '6 6',
      fillColor: '#68d354',
      fillOpacity: 0.08,
      interactive: false,
    }).addTo(map);

    //plot anonymous community markers showing only the bird species name
    communitySightings.forEach((item) => {
      const coords = [Number(item.latitude), Number(item.longitude)];
      if (!Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) return;

      const marker = L.marker(coords, { icon: createCommunityPinIcon() });
      marker.bindPopup(
        `
        <div style="font-family:sans-serif;min-width:130px;text-align:center;">
          <div style="font-size:11px;font-weight:700;color:#2e7d32;text-transform:uppercase;letter-spacing:0.4px;">
            Community Radar
          </div>
          <strong style="font-size:14px;color:#1b4332;">${item.common_name}</strong>
        </div>
      `
      );
      marker.addTo(communityLayerRef.current);
    });
  }, [communitySightings, showCommunityRadar, radarAnchorCoords, radarRadiusKm, isMapOpen]);

  //recenter map on user gps position when button is clicked
  const handleRecenter = () => {
    const map = mapInstanceRef.current;
    if (!map) return;

    //fly immediately to last known coordinates while requesting fresh gps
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

  //initialize leaflet map and start live gps tracking when overlay opens
  useEffect(() => {
    if (!isMapOpen || !mapContainerRef.current || mapInstanceRef.current) return;

    hasInitialCenterRef.current = false;

    //create map instance centered on user or fallback coordinates
    const map = L.map(mapContainerRef.current, {
      center: userCoords || DEFAULT_CENTER,
      zoom: 16,
      zoomControl: true,
    });

    //load esri street map tiles
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19,
      }
    ).addTo(map);

    mapInstanceRef.current = map;
    communityLayerRef.current = L.layerGroup().addTo(map);
    //recalculate map dimensions after overlay renders
    setTimeout(() => map.invalidateSize(), 150);

    //place initial user pin immediately using known or fallback location
    updatePinPosition(map, userCoords || DEFAULT_CENTER, true, false);

    //watch live gps position continuously while map stays open
    if (navigator.geolocation) {
      setLocating(true);
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const coords = [pos.coords.latitude, pos.coords.longitude];
          setUserCoords(coords);
          setLocating(false);

          //center camera only on first gps fix so user can pan freely afterward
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

    //stop gps watcher and destroy map instance when overlay closes
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      map.remove();
      mapInstanceRef.current = null;
      userMarkerRef.current = null;
      birdMarkerRef.current = null;
      communityLayerRef.current = null;
      radarCircleRef.current = null;
    };
  }, [isMapOpen]);

  //resize bottom drawer vertically when handle bar is dragged
  const handlePointerDown = (e) => {
    setIsDragging(true);
    dragStartY.current = e.clientY;
    dragStartHeight.current = drawerHeight;

    //calculate clamped drawer height as pointer moves
    const handlePointerMove = (moveEvent) => {
      const deltaY = dragStartY.current - moveEvent.clientY;
      const maxHeight = window.innerHeight * 0.8;
      const minHeight = 48;

      const newHeight = Math.min(
        maxHeight,
        Math.max(minHeight, dragStartHeight.current + deltaY)
      );
      setDrawerHeight(newHeight);
    };

    //clean up window pointer listeners when drag ends
    const handlePointerUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  //toggle state accordion open or closed
  const toggleState = (stateName) => {
    setExpandedStates((prev) => ({ ...prev, [stateName]: !prev[stateName] }));
  };

  //toggle city accordion open or closed
  const toggleCity = (stateName, cityName) => {
    const key = `${stateName}-${cityName}`;
    setExpandedCities((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  //open state bird info popup and fetch summary from State_Bird_Info if not cached
  const handleOpenStateInfo = async (e, stateName) => {
    e.stopPropagation();
    setStateInfoError(null);

    const cacheKey = stateName.trim().toLowerCase();
    if (stateInfoCacheRef.current[cacheKey]) {
      setStateInfoModal(stateInfoCacheRef.current[cacheKey]);
      return;
    }

    setStateInfoModal({
      state_name: stateName,
      living_conditions_summary: '',
      common_birds_summary: '',
    });
    setLoadingStateInfo(true);

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/state-info/${encodeURIComponent(stateName)}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `No regional profile available for ${stateName}.`);
      }

      const data = await res.json();
      stateInfoCacheRef.current[cacheKey] = data;
      setStateInfoModal(data);
    } catch (err) {
      setStateInfoError(err.message || `Could not load info for ${stateName}.`);
    } finally {
      setLoadingStateInfo(false);
    }
  };

  //select or deselect sighting record and lower drawer to reveal pin
  const handleSelectSighting = (sighting) => {
    if (selectedSighting?.sighting_id === sighting.sighting_id) {
      setSelectedSighting(null);
      return;
    }
    setSelectedSighting(sighting);
    if (drawerHeight > 220) {
      setDrawerHeight(180);
    }
  };

  //build browser image url from stored database path
  const getSightingImageUrl = (imagePath) => {
    if (!imagePath) return '';
    return imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  };

  return (
    <>
      {/*render fullscreen map overlay when open*/}
      {isMapOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: '#e2e8f0',
            zIndex: 100,
          }}
        >
          {/*mount leaflet map container*/}
          <div
            ref={mapContainerRef}
            style={{
              width: '100%',
              height: '100%',
            }}
          />

          {/*render floating green community radar pill docked right above the drawer*/}
          <div
            style={{
              position: 'fixed',
              bottom: `calc(${drawerHeight}px + ${isDesktop ? '14px' : '12px'})`,
              left: '50%',
              transform: 'translateX(-50%)',
              backgroundColor: 'rgba(240, 253, 244, 0.96)',
              border: '1.5px solid #95d5b2',
              borderRadius: '999px',
              padding: isDesktop ? '7px 14px' : '5px 10px',
              boxShadow: '0 4px 14px rgba(27, 67, 50, 0.18)',
              display: 'flex',
              alignItems: 'center',
              gap: isDesktop ? '8px' : '6px',
              transition: isDragging ? 'none' : 'bottom 0.2s ease',
              zIndex: 1001,
            }}
          >
            <button
              type="button"
              onClick={() => setShowCommunityRadar((prev) => !prev)}
              style={{
                border: 'none',
                borderRadius: '999px',
                padding: isDesktop ? '5px 12px' : '4px 10px',
                backgroundColor: showCommunityRadar ? '#2e7d32' : '#d8f3dc',
                color: showCommunityRadar ? '#ffffff' : '#1b4332',
                fontWeight: '700',
                fontSize: isDesktop ? '13.5px' : '12px',
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <span>📡</span>
              <span>
                Radar {showCommunityRadar ? `(${communitySightings.length})` : 'Off'}
              </span>
            </button>

            {showCommunityRadar && (
              <select
                aria-label="Community radar radius"
                value={radarRadiusKm}
                onChange={(e) => setRadarRadiusKm(Number(e.target.value))}
                style={{
                  border: '1px solid #95d5b2',
                  borderRadius: '999px',
                  padding: isDesktop ? '4px 10px' : '3px 8px',
                  fontSize: isDesktop ? '13px' : '11.5px',
                  fontWeight: '600',
                  color: '#1b4332',
                  backgroundColor: '#e8f5e9',
                  cursor: 'pointer',
                }}
              >
                {RADIUS_OPTIONS_KM.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            )}
          </div>

          {/*render draggable bottom sheet drawer*/}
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
            {/*render drag handle bar with larger desktop dimensions*/}
            <div
              onPointerDown={handlePointerDown}
              style={{
                height: isDesktop ? '52px' : '44px',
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
              {/*render white pill indicator*/}
              <div
                style={{
                  width: isDesktop ? '150px' : '120px',
                  height: isDesktop ? '12px' : '10px',
                  backgroundColor: '#ffffff',
                  borderRadius: '999px',
                }}
              />
            </div>

            {/*render scrollable sightings list container*/}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: isDesktop ? '16px 24px 28px' : '12px 16px 24px',
                display: 'flex',
                flexDirection: 'column',
                gap: isDesktop ? '12px' : '10px',
              }}
            >
              {/*display total count and clear pin button when sighting is active*/}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0 2px',
                }}
              >
                <span
                  style={{
                    fontSize: isDesktop ? '16px' : '13px',
                    fontWeight: '700',
                    color: '#334155',
                  }}
                >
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
                      padding: isDesktop ? '6px 14px' : '4px 10px',
                      fontSize: isDesktop ? '14px' : '12px',
                      fontWeight: '600',
                      cursor: 'pointer',
                    }}
                  >
                    ✕ Clear Pin
                  </button>
                )}
              </div>

              {/*display loading message while fetching*/}
              {loadingSightings && (
                <div
                  style={{
                    textAlign: 'center',
                    color: '#475569',
                    fontSize: isDesktop ? '15px' : '13px',
                    padding: '12px',
                  }}
                >
                  Loading sightings from MySQL...
                </div>
              )}

              {/*display error banner if fetch fails*/}
              {fetchError && (
                <div
                  style={{
                    backgroundColor: '#fee2e2',
                    color: '#991b1b',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    fontSize: isDesktop ? '14px' : '12.5px',
                  }}
                >
                  {fetchError}
                </div>
              )}

              {/*display empty state when no records exist*/}
              {!loadingSightings && !fetchError && sightings.length === 0 && (
                <div
                  style={{
                    textAlign: 'center',
                    color: '#475569',
                    fontSize: isDesktop ? '15px' : '13px',
                    padding: '12px',
                  }}
                >
                  No bird sightings recorded yet.
                </div>
              )}

              {/*render collapsible state groups*/}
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
                    {/*render state header bar with left-aligned count and (i) info trigger*/}
                    <div
                      onClick={() => toggleState(stateName)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleState(stateName);
                        }
                      }}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        backgroundColor: '#2e7d32',
                        color: '#ffffff',
                        padding: isDesktop ? '14px 20px' : '11px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontWeight: '700',
                        fontSize: isDesktop ? '18px' : '15px',
                        cursor: 'pointer',
                      }}
                    >
                      {/*group state name, sighting count, and (i) button together on the left*/}
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span>{stateName}</span>
                        <span
                          style={{
                            fontSize: isDesktop ? '15px' : '13px',
                            fontWeight: '500',
                            opacity: 0.9,
                          }}
                        >
                          • {stateCount} {stateCount === 1 ? 'sighting' : 'sightings'}
                        </span>
                        <button
                          type="button"
                          title={`Bird & habitat info for ${stateName}`}
                          aria-label={`Bird and habitat info for ${stateName}`}
                          onClick={(e) => handleOpenStateInfo(e, stateName)}
                          style={{
                            width: isDesktop ? '26px' : '22px',
                            height: isDesktop ? '26px' : '22px',
                            borderRadius: '50%',
                            border: '1.5px solid #a7e888',
                            backgroundColor: '#1b4332',
                            color: '#d8f3dc',
                            fontFamily: 'Georgia, serif',
                            fontStyle: 'italic',
                            fontWeight: '700',
                            fontSize: isDesktop ? '14px' : '12px',
                            lineHeight: 1,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          i
                        </button>
                      </span>
                      <span style={{ fontSize: isDesktop ? '15px' : '13px', opacity: 0.9 }}>
                        {isStateOpen ? '▲' : '▼'}
                      </span>
                    </div>

                    {/*render city subgroups when state is expanded*/}
                    {isStateOpen && (
                      <div
                        style={{
                          backgroundColor: '#e2e8f0',
                          padding: isDesktop ? '10px' : '8px',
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
                              {/*render city header button with count grouped on the left*/}
                              <button
                                onClick={() => toggleCity(stateName, cityName)}
                                style={{
                                  width: '100%',
                                  backgroundColor: '#95d5b2',
                                  color: '#1b4332',
                                  border: 'none',
                                  padding: isDesktop ? '12px 16px' : '9px 12px',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  fontWeight: '600',
                                  fontSize: isDesktop ? '16px' : '14px',
                                  cursor: 'pointer',
                                }}
                              >
                                {/*group city name and record count together on the left*/}
                                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span>{cityName}</span>
                                  <span
                                    style={{
                                      fontSize: isDesktop ? '14px' : '12px',
                                      fontWeight: '600',
                                    }}
                                  >
                                    ({records.length})
                                  </span>
                                </span>
                                <span style={{ fontSize: isDesktop ? '14px' : '12px' }}>
                                  {isCityOpen ? '▲' : '▼'}
                                </span>
                              </button>

                              {/*render sighting rows when city is expanded*/}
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
                                      <div
                                        key={rec.sighting_id}
                                        onClick={() => handleSelectSighting(rec)}
                                        role="button"
                                        tabIndex={0}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            handleSelectSighting(rec);
                                          }
                                        }}
                                        style={{
                                          width: '100%',
                                          textAlign: 'left',
                                          padding: isDesktop ? '14px 16px' : '10px 12px',
                                          borderBottom: '1px solid #f1f5f9',
                                          backgroundColor: isSelected ? '#fef9c3' : '#ffffff',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          justifyContent: 'flex-start',
                                          alignItems: 'center',
                                          gap: '10px',
                                          flexWrap: 'wrap',
                                        }}
                                      >
                                        <div>
                                          <div
                                            style={{
                                              fontWeight: '700',
                                              fontSize: isDesktop ? '16px' : '13.5px',
                                              color: '#1e293b',
                                            }}
                                          >
                                            {isSelected ? '📍 ' : '🐦 '}
                                            {rec.common_name}
                                          </div>
                                          <div
                                            style={{
                                              fontSize: isDesktop ? '13.5px' : '11.5px',
                                              color: '#64748b',
                                              fontStyle: 'italic',
                                            }}
                                          >
                                            {rec.scientific_name} • {rec.observed_at.split(' ')[0]}
                                          </div>
                                        </div>

                                        {/*keep confidence pill and photo preview button together on the left*/}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                          <span
                                            style={{
                                              fontSize: isDesktop ? '14px' : '12px',
                                              fontWeight: '700',
                                              color: '#2e7d32',
                                              backgroundColor: '#d8f3dc',
                                              padding: isDesktop ? '4px 12px' : '3px 8px',
                                              borderRadius: '999px',
                                            }}
                                          >
                                            {rec.confidence_score}%
                                          </span>

                                          {/*open photo popup without toggling map pin selection*/}
                                          <button
                                            type="button"
                                            title="View bird photo"
                                            aria-label={`View photo of ${rec.common_name}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setPhotoModalSighting(rec);
                                            }}
                                            style={{
                                              border: '1px solid #cbd5e1',
                                              backgroundColor: '#ffffff',
                                              borderRadius: '999px',
                                              padding: isDesktop ? '4px 10px' : '2px 8px',
                                              fontSize: isDesktop ? '15px' : '13px',
                                              lineHeight: 1.2,
                                              cursor: 'pointer',
                                            }}
                                          >
                                            🖼️
                                          </button>
                                        </div>
                                      </div>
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

          {/*render state avian overview popup modal when (i) button is clicked*/}
          {stateInfoModal && (
            <div
              onClick={() => setStateInfoModal(null)}
              style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '16px',
                zIndex: 1200,
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'relative',
                  width: '100%',
                  maxWidth: isDesktop ? '460px' : '350px',
                  backgroundColor: '#ffffff',
                  border: '2px solid #95d5b2',
                  borderRadius: '16px',
                  padding: isDesktop ? '22px' : '18px',
                  boxShadow: '0 14px 36px rgba(27, 67, 50, 0.28)',
                  textAlign: 'left',
                }}
              >
                {/*close button in top-right corner*/}
                <button
                  type="button"
                  onClick={() => setStateInfoModal(null)}
                  aria-label="Close state bird info"
                  style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    width: isDesktop ? '32px' : '28px',
                    height: isDesktop ? '32px' : '28px',
                    borderRadius: '50%',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    color: '#1e293b',
                    fontSize: isDesktop ? '15px' : '13px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ✕
                </button>

                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: '700',
                    letterSpacing: '0.6px',
                    textTransform: 'uppercase',
                    color: '#2e7d32',
                  }}
                >
                  Regional Avian Guide
                </div>
                <h3
                  style={{
                    margin: '4px 0 14px',
                    fontSize: isDesktop ? '20px' : '18px',
                    color: '#1b4332',
                  }}
                >
                  {stateInfoModal.state_name}
                </h3>

                {loadingStateInfo ? (
                  <div
                    style={{
                      padding: '16px 0',
                      color: '#475569',
                      fontSize: isDesktop ? '14.5px' : '13px',
                    }}
                  >
                    Loading regional habitat data...
                  </div>
                ) : stateInfoError ? (
                  <div
                    style={{
                      backgroundColor: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      color: '#166534',
                      padding: '12px',
                      borderRadius: '10px',
                      fontSize: isDesktop ? '14px' : '13px',
                    }}
                  >
                    {stateInfoError}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {stateInfoModal.living_conditions_summary && (
                      <div
                        style={{
                          backgroundColor: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          borderRadius: '10px',
                          padding: isDesktop ? '12px 14px' : '10px 12px',
                        }}
                      >
                        <div
                          style={{
                            fontSize: isDesktop ? '13px' : '12px',
                            fontWeight: '700',
                            color: '#1b4332',
                            marginBottom: '4px',
                          }}
                        >
                          🌿 Living Conditions & Habitat
                        </div>
                        <p
                          style={{
                            margin: 0,
                            fontSize: isDesktop ? '14px' : '13px',
                            lineHeight: 1.5,
                            color: '#334155',
                          }}
                        >
                          {stateInfoModal.living_conditions_summary}
                        </p>
                      </div>
                    )}

                    {stateInfoModal.common_birds_summary && (
                      <div
                        style={{
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '10px',
                          padding: isDesktop ? '12px 14px' : '10px 12px',
                        }}
                      >
                        <div
                          style={{
                            fontSize: isDesktop ? '13px' : '12px',
                            fontWeight: '700',
                            color: '#1b4332',
                            marginBottom: '4px',
                          }}
                        >
                          🐦 Common Birds in {stateInfoModal.state_name}
                        </div>
                        <p
                          style={{
                            margin: 0,
                            fontSize: isDesktop ? '14px' : '13px',
                            lineHeight: 1.5,
                            color: '#334155',
                          }}
                        >
                          {stateInfoModal.common_birds_summary}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/*render small photo preview popup modal when 🖼️ button is clicked*/}
          {photoModalSighting && (
            <div
              onClick={() => setPhotoModalSighting(null)}
              style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '16px',
                zIndex: 1200,
              }}
            >
              {/*stop clicks inside modal card from closing popup*/}
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'relative',
                  width: '100%',
                  maxWidth: isDesktop ? '420px' : '340px',
                  backgroundColor: '#ffffff',
                  borderRadius: '14px',
                  padding: isDesktop ? '20px' : '16px',
                  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.25)',
                  textAlign: 'center',
                }}
              >
                {/*close button in top-right corner of popup*/}
                <button
                  type="button"
                  onClick={() => setPhotoModalSighting(null)}
                  aria-label="Close photo preview"
                  style={{
                    position: 'absolute',
                    top: '10px',
                    right: '10px',
                    width: isDesktop ? '32px' : '28px',
                    height: isDesktop ? '32px' : '28px',
                    borderRadius: '50%',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#1e293b',
                    fontSize: isDesktop ? '16px' : '14px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ✕
                </button>

                {/*render captured bird photo from uploads directory*/}
                <img
                  src={getSightingImageUrl(photoModalSighting.image_path)}
                  alt={photoModalSighting.common_name}
                  style={{
                    width: '100%',
                    maxHeight: isDesktop ? '260px' : '220px',
                    objectFit: 'cover',
                    borderRadius: '10px',
                    marginTop: '12px',
                    backgroundColor: '#f1f5f9',
                  }}
                />

                {/*render bird common and scientific name below photo*/}
                <h3
                  style={{
                    margin: '12px 0 4px',
                    fontSize: isDesktop ? '18px' : '16px',
                    color: '#1e293b',
                  }}
                >
                  {photoModalSighting.common_name}
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: isDesktop ? '14px' : '12.5px',
                    fontStyle: 'italic',
                    color: '#64748b',
                  }}
                >
                  {photoModalSighting.scientific_name}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/*render floating compass toggle button scaled up for desktop*/}
      <button
        onClick={() => setIsMapOpen(!isMapOpen)}
        aria-label="Toggle Map"
        style={{
          position: 'fixed',
          right: isDesktop ? '32px' : '24px',
          bottom: isMapOpen
            ? isDesktop
              ? 'calc(100dvh - 156px)'
              : 'calc(100dvh - 136px)'
            : isDesktop
            ? '32px'
            : '24px',
          width: isDesktop ? '80px' : '64px',
          height: isDesktop ? '80px' : '64px',
          borderRadius: '50%',
          backgroundColor: '#68d354',
          border: 'none',
          fontSize: isDesktop ? '44px' : '36px',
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

      {/*render floating gps recenter button scaled up for desktop when map is open*/}
      {isMapOpen && (
        <button
          onClick={handleRecenter}
          aria-label="Recenter on my location"
          title="Recenter on my location"
          style={{
            position: 'fixed',
            right: isDesktop ? '36px' : '28px',
            top: isDesktop ? '176px' : '148px',
            width: isDesktop ? '72px' : '56px',
            height: isDesktop ? '72px' : '56px',
            borderRadius: '50%',
            backgroundColor: '#a7e888',
            border: 'none',
            fontSize: isDesktop ? '36px' : '28px',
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

//export mapview component as default
export default MapView;