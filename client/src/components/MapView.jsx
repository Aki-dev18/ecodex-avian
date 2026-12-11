import { useState, useRef } from 'react';

function MapView() {
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [drawerHeight, setDrawerHeight] = useState(240); // Default height in px
  const [isDragging, setIsDragging] = useState(false);
  const dragStartY = useRef(0);
  const dragStartHeight = useRef(240);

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
            backgroundColor: '#ffffff',
            backgroundImage:
              'linear-gradient(#cbd5e1 1px, transparent 1px), linear-gradient(90deg, #cbd5e1 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            zIndex: 100,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}
        >
          {/* Map Area */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <span
              style={{
                fontWeight: '600',
                color: '#475569',
                background: 'white',
                padding: '6px 14px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0'
              }}
            >
              Map Canvas (UI Preview)
            </span>
          </div>

          {/* Draggable Bottom Sheet Drawer */}
          <div
            style={{
              height: `${drawerHeight}px`,
              backgroundColor: '#cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 -4px 16px rgba(0, 0, 0, 0.12)',
              transition: isDragging ? 'none' : 'height 0.2s ease',
              userSelect: 'none'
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
                flexShrink: 0
              }}
              title="Drag up or down"
            >
              {/* White Pill Handle */}
              <div
                style={{
                  width: '120px',
                  height: '10px',
                  backgroundColor: '#ffffff',
                  borderRadius: '999px'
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
                fontSize: '14px'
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
          zIndex: 200
        }}
      >
        🧭
      </button>
    </>
  );
}

export default MapView;