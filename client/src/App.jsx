import { useState, useEffect } from "react";
import "./App.css";

// Test data for bird
const species = 
[
{
  speciesID: 1,
  commonName: "Barred buttonquail",
  scientificName: "Turnix suscitator",
  conservation_status: "Least concern",
  description: "Common quail found in Malaysia."
},
];

// Test data for user dex entry
const userDex = 
[
{
  userID: 1,
  speciesID: 1,
  firstCaught: new Date("2026-12-17T16:58:00"),
  sightingCount: 3
},
];

export default function App()
{
  const [isDexOpen, setIsDexOpen] = useState(false);

  const validID = new Set(species.map((s) => s.speciesID));

  const caughtMap = new Map(userDex.filter((entry) => entry.speciesID != null && validID.has(entry.speciesID)).map((entry) => [entry.speciesID, entry]));

  //Close popup on Esc key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsDexOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className="app-container">
      <h1>EcoDex Avian</h1>

      <button
      type="button"
      className="dex-button"
      onClick={() => setIsDexOpen(true)}
      aria-label="Open EcoDex"
      title="Open EcoDex">
        <img src="/birdIcon.png" alt="EcoDex" className="dex-button-image" />
      </button>

      {isDexOpen && (
        <div
        className="dex-modal-backdrop"
        onClick={() => setIsDexOpen(false)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dexModalTitle">
          <div
          className="dex-modal-card"
          onClick={(e) => e.stopPropagation()}>
            <div className="dex-modal-header">
              <h2 id="dexModalTitle">EcoDex</h2>
              <button
              type="button"
              className="dex-close-button"
              aria-label="Close popup"
              onClick={() => setIsDexOpen(false)}>
                &times;
              </button>
            </div>
            <div className="dex-modal-body">
              <p>
                <strong>Progress:</strong> {caughtMap.size} / {species.length}{" "}
                Species Discovered
              </p>
              <div className="dex-grid">
                {species.map((sp) => {
                  const caught = caughtMap.get(sp.speciesID);
                  return (
                    <div
                    key={sp.speciesID}
                    className={`dex-card ${caught ? "" : "locked"}`}>
                      <div>
                        <strong>{caught ? sp.commonName : "???"}</strong>
                      </div>
                      <div>
                        <em>{caught ? sp.scientificName : "Undiscovered"}</em>
                      </div>
                      <div>Status: {caught ? sp.conservation_status : "Unknown"}</div>
                      <div>First sighting: {caught ? caught.firstCaught.toLocaleDateString() : "Unknown"}</div>
                      <div>Sightings: {caught ? caught.sightingCount : 0}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}