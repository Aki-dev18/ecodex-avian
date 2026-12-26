import { useEffect, useMemo, useRef, useState } from 'react';

function calculateQuizXp(score, totalScore, possibleXp) {
  if (!totalScore || totalScore <= 0 || !score || score <= 0) return 0;
  return Math.round((score / totalScore) * possibleXp);
}

function shuffleArray(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuizQuestions(sightings, catalogSpecies) {
  if (!sightings.length) return [];

  const poolNames = Array.from(
    new Set([
      ...sightings.map((s) => s.common_name).filter(Boolean),
      ...catalogSpecies.map((sp) => sp.commonName ?? sp.common_name).filter(Boolean),
    ])
  );

  const selectedSightings = shuffleArray(sightings).slice(0, 5);

  return selectedSightings.map((item, idx) => {
    const correct = item.common_name;
    const distractors = shuffleArray(
      poolNames.filter((name) => name.toLowerCase() !== String(correct).toLowerCase())
    ).slice(0, 3);

    const options = shuffleArray([correct, ...distractors]);
    return {
      id: `${item.sighting_id ?? idx}-${idx}`,
      imageUrl: item.imageUrl,
      correct,
      options,
    };
  });
}

function createSolvedBoard(size) {
  return Array.from({ length: size * size }, (_, i) => i);
}

// Guarantee solvability by applying random legal blank swaps from solved state
function createShuffledSlidingBoard(size, moves = 140) {
  const board = createSolvedBoard(size);
  let blankIdx = board.length - 1;
  let prevBlank = -1;

  for (let step = 0; step < moves; step++) {
    const r = Math.floor(blankIdx / size);
    const c = blankIdx % size;
    const neighbors = [];
    if (r > 0) neighbors.push(blankIdx - size);
    if (r < size - 1) neighbors.push(blankIdx + size);
    if (c > 0) neighbors.push(blankIdx - 1);
    if (c < size - 1) neighbors.push(blankIdx + 1);

    const candidates = neighbors.filter((n) => n !== prevBlank);
    const nextIdx = candidates[Math.floor(Math.random() * candidates.length)];

    [board[blankIdx], board[nextIdx]] = [board[nextIdx], board[blankIdx]];
    prevBlank = blankIdx;
    blankIdx = nextIdx;
  }

  return board;
}

function QuizRunner({ questions, onFinish }) {
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState(null);

  if (!questions.length) {
    return <p>No uploaded bird photos found for this account yet.</p>;
  }

  const current = questions[index];

  function handleAnswer(option) {
    if (picked !== null) return;
    setPicked(option);
    const nextScore = option === current.correct ? score + 1 : score;
    setScore(nextScore);

    setTimeout(() => {
      if (index + 1 < questions.length) {
        setIndex((prev) => prev + 1);
        setPicked(null);
      } else {
        onFinish({score: nextScore, totalScore: questions.length});
      }
    }, 650);
  }

  return (
    <div className="quest-game-panel">
      <p>
        Question <strong>{index + 1} / {questions.length}</strong> — Score: <strong>{score}</strong>
      </p>
      <img src={current.imageUrl} alt="Captured bird" className="quest-photo-preview" />
      <div className="quest-options-grid">
        {current.options.map((opt) => {
          const isCorrect = opt === current.correct;
          const isPicked = opt === picked;
          const cls = picked
            ? isCorrect
              ? 'correct'
              : isPicked
                ? 'wrong'
                : ''
            : '';
          return (
            <button
              key={opt}
              type="button"
              className={`quest-option-btn ${cls}`}
              disabled={picked !== null}
              onClick={() => handleAnswer(opt)}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Jigsaw3x3Runner({ photo, onFinish }) {
  const [pieces, setPieces] = useState(() => {
    const solved = createSolvedBoard(3);
    let shuffled = shuffleArray(solved);
    if (shuffled.every((v, i) => v === i)) {
      [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    }
    return shuffled;
  });
  const [selectedIdx, setSelectedIdx] = useState(null);

  if (!photo) {
    return <p>No uploaded bird photo found for this account yet.</p>;
  }

  const completedRef = useRef(false);

  function swapPieces(a, b) {
  if (a === b || completedRef.current) return;
  const next = [...pieces];
  [next[a], next[b]] = [next[b], next[a]];
  setPieces(next);

  if (next.every((v, i) => v === i)) {
    completedRef.current = true;
    setTimeout(() => onFinish(true), 250);
  }
  }

  function handleClick(idx) {
    if (selectedIdx === null) {
      setSelectedIdx(idx);
    } else {
      swapPieces(selectedIdx, idx);
      setSelectedIdx(null);
    }
  }

  return (
    <div className="quest-game-panel">
      <p>
        Jigsaw target: <strong>{photo.common_name}</strong> (click two tiles or drag to swap)
      </p>
      <div className="puzzle-grid puzzle-3x3">
        {pieces.map((pieceVal, slotIdx) => {
          const row = Math.floor(pieceVal / 3);
          const col = pieceVal % 3;
          return (
            <button
              key={slotIdx}
              type="button"
              draggable
              onDragStart={(e) => e.dataTransfer.setData('text/plain', String(slotIdx))}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const fromIdx = Number(e.dataTransfer.getData('text/plain'));
                if (Number.isInteger(fromIdx)) swapPieces(fromIdx, slotIdx);
              }}
              onClick={() => handleClick(slotIdx)}
              className={`puzzle-tile ${selectedIdx === slotIdx ? 'selected' : ''}`}
              style={{
                backgroundImage: `url("${photo.imageUrl}")`,
                backgroundSize: '300% 300%',
                backgroundPosition: `${(col / 2) * 100}% ${(row / 2) * 100}%`,
              }}
              aria-label={`Jigsaw piece ${slotIdx + 1}`}
            />
          );
        })}
      </div>
    </div>
  );
}

function Sliding4x4Runner({ photo, onFinish }) {
  const [board, setBoard] = useState(() => createShuffledSlidingBoard(4, 160));
  const [moves, setMoves] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [showNumbers, setShowNumbers] = useState(false);

  if (!photo) {
    return <p>No uploaded bird photo found for this account yet.</p>;
  }

  const blankTile = 15;

  const completedRef = useRef(false);

function handleTileClick(idx) {
  if (completedRef.current) return;
  const blankIdx = board.indexOf(blankTile);
  const r1 = Math.floor(idx / 4);
  const c1 = idx % 4;
  const r2 = Math.floor(blankIdx / 4);
  const c2 = blankIdx % 4;

  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

  const next = [...board];
  [next[idx], next[blankIdx]] = [next[blankIdx], next[idx]];
  setBoard(next);
  setMoves((m) => m + 1);

  if (next.every((v, i) => v === i)) {
    completedRef.current = true;
    setTimeout(() => onFinish(true), 250);
  }
}

  return (
    <div className="quest-game-panel">
      <div className="puzzle-toolbar">
        <p>
          4×4 Sliding: <strong>{photo.common_name}</strong> — Moves: <strong>{moves}</strong>
        </p>
        <div className="puzzle-toolbar-actions">
          <button type="button" onClick={() => setShowHint((v) => !v)}>
            {showHint ? 'Hide Reference' : 'Reference'}
          </button>
          <button type="button" onClick={() => setShowNumbers((v) => !v)}>
            {showNumbers ? 'Hide #' : 'Tile #'}
          </button>
        </div>
      </div>

      <div className="puzzle-stage">
        <div className="puzzle-grid puzzle-4x4">
          {board.map((tileVal, idx) => {
            if (tileVal === blankTile) {
              return <div key={idx} className="puzzle-tile blank" />;
            }
            const row = Math.floor(tileVal / 4);
            const col = tileVal % 4;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleTileClick(idx)}
                className="puzzle-tile"
                style={{
                  backgroundImage: `url("${photo.imageUrl}")`,
                  backgroundSize: '400% 400%',
                  backgroundPosition: `${(col / 3) * 100}% ${(row / 3) * 100}%`,
                }}
                aria-label={`Sliding tile ${tileVal + 1}`}
              >
                {showNumbers && <span className="puzzle-tile-num">{tileVal + 1}</span>}
              </button>
            );
          })}
        </div>

        {showHint && (
          <img
            src={photo.imageUrl}
            alt={`${photo.common_name} reference`}
            className="puzzle-reference-overlay"
          />
        )}
      </div>
    </div>
  );
}

export default function QuestModal({
  quest,
  currentUserID,
  username,
  species,
  resolveSightingImageUrl,
  onClose,
  onComplete,
}) {
  const [sightings, setSightings] = useState([]);
  const [loadingPhotos, setLoadingPhotos] = useState(true);
  const [sessionSeed, setSessionSeed] = useState(0);

  useEffect(() => {
    if (!quest) return;
    let cancelled = false;

    async function loadUserSightings() {
      setLoadingPhotos(true);
      try {
        const res = await fetch(`/api/sightings?user_id=${encodeURIComponent(currentUserID)}`);
        const data = res.ok ? await res.json() : [];
        if (!cancelled) {
          const normalized = (Array.isArray(data) ? data : [])
            .map((row) => ({
              ...row,
              imageUrl: resolveSightingImageUrl(row.image_path),
            }))
            .filter((row) => Boolean(row.imageUrl));
          setSightings(normalized);
        }
      } catch {
        if (!cancelled) setSightings([]);
      } finally {
        if (!cancelled) setLoadingPhotos(false);
      }
    }

    loadUserSightings();
    return () => {
      cancelled = true;
    };
  }, [quest, currentUserID, resolveSightingImageUrl]);

  const quizQuestions = useMemo(
    () => buildQuizQuestions(sightings, species),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sightings, species, sessionSeed]
  );

  const randomPhoto = useMemo(() => {
    if (!sightings.length) return null;
    return sightings[Math.floor(Math.random() * sightings.length)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sightings, sessionSeed]);

  if (!quest) return null;

  return (
    <div className="dex-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="dex-modal-card quest-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="dex-modal-header">
          <h2>
            {quest.label} — {username}
          </h2>
          <button type="button" className="dex-close-button" onClick={onClose} aria-label="Close quest">
            &times;
          </button>
        </div>

        <div className="dex-modal-body">
          {loadingPhotos ? (
            <p>Loading your uploaded bird photos...</p>
          ) : (
            <>
              {quest.id === 'quiz' && (
                <QuizRunner
                  key={`quiz-${sessionSeed}`}
                  questions={quizQuestions}
                  onFinish={({score, totalScore}) => {
                    const earnedXP = calculateQuizXp(score, totalScore, quest.xpReward);
                    onComplete(quest.id, earnedXP, {score,totalScore});
                    console.log('QUIZ XP DEBUG:', { score, totalScore, possibleXp: quest.xpReward, earnedXP });
                  }}
                />
              )}

              {quest.id === 'puzzle' && (
                <Jigsaw3x3Runner
                  key={`jigsaw-${sessionSeed}`}
                  photo={randomPhoto}
                  onFinish={(passed) => onComplete(quest.id, passed ? quest.xpReward : 0, passed)}
                />
              )}

              {quest.id === 'puzzle_hard' && (
                <Sliding4x4Runner
                  key={`sliding-${sessionSeed}`}
                  photo={randomPhoto}
                  onFinish={(passed) => onComplete(quest.id, passed ? quest.xpReward : 0, passed)}
                />
              )}

              <div className="quest-modal-actions">
                <button type="button" onClick={() => setSessionSeed((s) => s + 1)}>
                  New Random Photo
                </button>
                <button type="button" onClick={onClose}>
                  Close
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}