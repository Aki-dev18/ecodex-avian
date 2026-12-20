import { useState, useEffect } from "react";
import "./App.css";

/*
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
{
  speciesID: 2,
  commonName: "Domestic chicken",
  scientificName: "Gallus gallus domesticus",
  conservation_status: "Domesticated",
  description: "Common farm and backyard bird raised worldwide for eggs and meat."
},
{
  speciesID: 3,
  commonName: "Domestic duck",
  scientificName: "Anas platyrhynchos domesticus",
  conservation_status: "Domesticated",
  description: "Domesticated waterfowl descended from the mallard, widely kept for eggs, meat, and down."
},
{
  speciesID: 4,
  commonName: "Rock pigeon",
  scientificName: "Columba livia domestica",
  conservation_status: "Least concern",
  description: "Domesticated pigeon historically bred for homing, racing, and as a pet."
},
{
  speciesID: 5,
  commonName: "Budgerigar",
  scientificName: "Melopsittacus undulatus",
  conservation_status: "Least concern",
  description: "Small, social parakeet native to Australia and widely kept as a companion bird."
},
];

//Test data for user dex entry
const userDex = 
[
{
  userID: 1,
  speciesID: 1,
  firstCaught: new Date("2026-12-17T16:58:00"),
  sightingCount: 3
},
{
  userID: 2,
  speciesID: 3,
  firstCaught: new Date("2026-12-15T16:58:00"),
  sightingCount: 7
},
{
  userID: 2,
  speciesID: 5,
  firstCaught: new Date("2026-12-16T16:58:00"),
  sightingCount: 2
},
];
*/

function pickRandomUnique(items, count)
{
  if (!items || items.length === 0 || count <= 0) 
  {
    return [];
  }
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--)
  {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function badgeTier(numberOfCatch, numberOfSpecies)
{
  const percent = Math.round(numberOfCatch / numberOfSpecies * 100);
  const tier0 = 
  [
    {
      name: "Novice Observer",
      description: "Use EcoDex for the first time",
      rarity: "Common",
      image: "/tier0.png"
    },
  ];
  let tier1, tier2, tier3, tier4, tier5, tier6, tier7;
  if (percent >= 1)
  {
    tier1 = 
    [
      {
        name: "Trail Scout",
      description: "Discover 1% of all bird species",
      rarity: "Uncommon",
      image: "/tier1.png"
      },
    ];
  }
  else
  {
    tier1 = 
    [
      {
      name: "Locked",
      description: "Discover 1% of all bird species",
      rarity: "???",
      image: "/tier1-locked.png"
      },
    ];
  }
  if (percent >= 5)
  {
    tier2 = 
    [
      {
      name: "Canopy Watcher",
      description: "Discover 5% of all bird species",
      rarity: "Rare",
      image: "/tier2.png"
      },
    ];
  }
  else
  {
    tier2 = 
    [
      {
      name: "Locked",
      description: "Discover 5% of all bird species",
      rarity: "???",
      image: "/tier2-locked.png"
      },
    ];
  }
  if (percent >= 10)
  {
    tier3 = 
    [
      {
        name: "Habitat Tracker",
      description: "Discover 10% of all bird species",
      rarity: "Epic",
      image: "/tier3.png"
      },
    ];
  }
  else
  {
    tier3 = 
    [
      {
      name: "Locked",
      description: "Discover 10% of all bird species",
      rarity: "???",
      image: "/tier3-locked.png"
      },
    ];
  }
  if (percent >= 25)
  {
    tier4 = 
    [
      {
      name: "Species Archivist",
      description: "Discover 25% of all bird species",
      rarity: "Legendary",
      image: "/tier4.png"
      },
    ];
  }
  else
  {
    tier4 = 
    [
      {
      name: "Locked",
      description: "Discover 25% of all bird species",
      rarity: "???",
      image: "/tier4-locked.png"
      },
    ];
  }
  if (percent >= 50)
  {
    tier5 = 
    [
      {
        name: "Avian Warden",
      description: "Discover 50% of all bird species",
      rarity: "Mythic",
      image: "/tier5.png"
      },
    ];
  }
  else
  {
    tier5 = 
    [
      {
      name: "Locked",
      description: "Discover 50% of all bird species",
      rarity: "???",
      image: "/tier5-locked.png"
      },
    ];
  }
  if (percent >= 75)
  {
    tier6 = 
    [
      {
      name: "Master Chronicler",
      description: "Discover 75% of all bird species",
      rarity: "Exotic",
      image: "/tier6.png"
      },
    ];
  }
  else
  {
    tier6 = 
    [
      {
      name: "Locked",
      description: "Discover 25% of all bird species",
      rarity: "???",
      image: "/tier6-locked.png"
      },
    ];
  }
  if (percent >= 100)
  {
    tier7 = 
    [
      {
        name: "EcoDex Guardian",
      description: "Discover 100% of all bird species",
      rarity: "Transcendent",
      image: "/tier7.png"
      },
    ];
  }
  else
  {
    tier7 = 
    [
      {
      name: "Locked",
      description: "Discover 100% of all bird species",
      rarity: "???",
      image: "/tier7-locked.png"
      },
    ];
  }
  return [tier0, tier1, tier2, tier3, tier4, tier5, tier6, tier7];
}

export default function App()
{
  const [isDexOpen, setIsDexOpen] = useState(false);

  // Real data from ecodex_avian database
  const [species, setSpecies] = useState([]);
  const [userDex, setUserDex] = useState([]);
  const currentUserID = 1;

  useEffect(() => {
    let cancelled = false;
    
    async function leadDexData() {
      const [speciesRes, dexRes] = await Promise.all([
        fetch("http://localhost:4000/api/species"),
        fetch(`http://localhost:4000/api/user_dex/${currentUserID}`),
      ]);

      if (!speciesRes.ok || !dexRes.ok) {
        throw new Error(`API error: ${speciesRes.status} / ${dexRes.status}`);
      }
      const [speciesData, dexData] = await Promise.all([
        speciesRes.json(),
        dexRes.json(),
      ]);
      if (!cancelled) {
        setSpecies(speciesData);
        setUserDex(dexData);
      }
    }
    leadDexData().catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [currentUserID]);

  const validID = new Set(species.map((s) => s.speciesID));

  const caughtMap = new Map(userDex.filter((entry) => entry.userID === currentUserID && entry.speciesID != null && validID.has(entry.speciesID)).map((entry) => [entry.speciesID, entry]));

  const UndiscoveredSpecies = species.filter((sp) => !caughtMap.has(sp.speciesID));

  const questTargets = pickRandomUnique(UndiscoveredSpecies, 3);

  const badge = badgeTier(caughtMap.size,species.length);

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
              <div className="dex-quest">
                <p>
                  <strong>Quests</strong>
                </p>
                <p>Quest 1: {questTargets[0] ? `Find a ${questTargets[0].commonName}` : "None available"}</p>
                <p>Quest 2: {questTargets[1] ? `Find a ${questTargets[1].commonName}` : "None available"}</p>
                <p>Quest 3: {questTargets[2] ? `Find a ${questTargets[2].commonName}` : "None available"}</p>
              </div>
              <div className="dex-badge">
                <p>
                  <strong>Badges</strong>
                </p>
                <div className="badge-grid">
                  {
                    badge.map((tierBadge, index) => {
                      const b = tierBadge[0];
                      const isLocked = b.name === "Locked";

                      return (
                        <div key={index} className={`badge-card ${isLocked ? "locked" : ""}`}>
                          <img src={b.image} alt={b.name} className="badge-image" />
                          <div>
                            <strong>{b.name}</strong>
                          </div>
                          <div>Rarity: {b.rarity}</div>
                          <div>{b.description}</div>
                        </div>
                      );
                    })}
                </div>
              </div>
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
                      <div>First sighting:{" "}{caught?.firstCaught ? new Date(caught.firstCaught).toLocaleDateString() : "Unknown"}</div>
                      <div>Sightings: {caught ? caught.sightingCount : 0}</div>
                      <div>Description: {caught ? sp.description : "Unknown"}</div>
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