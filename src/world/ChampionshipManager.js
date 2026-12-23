import { getAvailableCharacters } from '../config/characters.js';
import { SPRITE_GROUPS } from '../config/sprites.js';
import { getTrackById } from '../config/tracks.js';

export const GAME_MODES = Object.freeze({
  SINGLE_RACE: 'SINGLE_RACE',
  CHAMPIONSHIP: 'CHAMPIONSHIP',
});

export const CHAMPIONSHIP_TRACK_ORDER = Object.freeze([
  'rodovia_expediente',
  'praia_atestado',
  'sertao_planilha',
  'serra_do_cafe',
  'selva_burnout',
]);

export const CHAMPIONSHIP_QUALIFY_MAX_POS = 4;

/**
 * Tabela de pontuação estilo arcade/F1 simplificado (1º ao 10º lugar).
 */
export const POINTS_BY_POSITION = Object.freeze([25, 18, 15, 12, 10, 8, 6, 4, 2, 1]);
export const CHAMPIONSHIP_POINTS_TABLE = POINTS_BY_POSITION;

/**
 * Curva progressiva de dificuldade da IA por etapa (currentRound 0..4):
 * - speedMultiplier: multiplicador de velocidade dos rivais (0.90x -> 1.12x)
 * - maxReactionDelay: atraso máximo de reação no sinal verde (diminui por etapa)
 * - steerAggression: agilidade de desvio/faixa dos rivais
 */
export const CHAMPIONSHIP_AI_DIFFICULTY = Object.freeze([
  Object.freeze({ round: 1, speedMultiplier: 0.90, maxReactionDelay: 0.42, steerAggression: 0.92 }),
  Object.freeze({ round: 2, speedMultiplier: 0.95, maxReactionDelay: 0.34, steerAggression: 1.00 }),
  Object.freeze({ round: 3, speedMultiplier: 1.00, maxReactionDelay: 0.26, steerAggression: 1.08 }),
  Object.freeze({ round: 4, speedMultiplier: 1.05, maxReactionDelay: 0.18, steerAggression: 1.16 }),
  Object.freeze({ round: 5, speedMultiplier: 1.12, maxReactionDelay: 0.10, steerAggression: 1.26 }),
]);

export function getChampionshipDifficulty(roundIndex = 0) {
  const clamped = Math.max(0, Math.min(CHAMPIONSHIP_AI_DIFFICULTY.length - 1, roundIndex));
  return CHAMPIONSHIP_AI_DIFFICULTY[clamped];
}

const PLACEHOLDER_RIVAL_NAMES = Object.freeze([
  'CEO DO CAFÉ',
  'TECH LEAD TURBO',
  'SCRUM MASTER',
  'DIRETOR DE RH',
  'DEV FULLSTACK',
  'GERENTE DE TI',
  'ANALISTA SÊNIOR',
  'SUPORTE N3',
  'ESTAGIÁRIO FLASH',
]);

/**
 * ChampionshipManager — Gerencia o estado do Campeonato (World Tour) em 5 etapas,
 * mantendo os 10 participantes fixos no grid (nomes, sprites e ritmo base),
 * pontuação acumulada (POINTS_BY_POSITION), corte Top 4 e histórico.
 */
export class ChampionshipManager {
  constructor() {
    this.state = this._createEmptyState();
  }

  _createEmptyState() {
    return {
      active: false,
      eliminated: false,
      completed: false,
      currentRound: 0,
      trackOrder: [...CHAMPIONSHIP_TRACK_ORDER],
      roster: [],
      standings: [],
      history: [],
    };
  }

  reset() {
    this.state = this._createEmptyState();
    return this.state;
  }

  /**
   * Inicializa um novo campeonato zerando pontos e fixando os 10 pilotos do grid
   * (jogador + demais personagens selecionáveis + placeholders com cores/sprites fixos).
   *
   * @param {{ id: string, name: string }} playerCharacter
   */
  init(playerCharacter) {
    const { RIVALS } = SPRITE_GROUPS;
    const characterRivals = getAvailableCharacters().filter((c) => c.id !== playerCharacter.id);

    const rivalRoster = [];
    for (let i = 0; i < Math.min(9, characterRivals.length); i++) {
      const char = characterRivals[i];
      rivalRoster.push({
        id: `rival_${char.id}`,
        characterId: char.id,
        name: char.name.toUpperCase(),
        isCharacterRival: true,
        isPlayer: false,
        sprite: RIVALS[i % RIVALS.length],
        basePace: 0.78 + (i % 3) * 0.03,
      });
    }

    let placeholderIdx = 0;
    while (rivalRoster.length < 9) {
      const slot = rivalRoster.length;
      rivalRoster.push({
        id: `rival_placeholder_${placeholderIdx + 1}`,
        characterId: null,
        name: PLACEHOLDER_RIVAL_NAMES[placeholderIdx % PLACEHOLDER_RIVAL_NAMES.length],
        isCharacterRival: false,
        isPlayer: false,
        sprite: RIVALS[placeholderIdx % RIVALS.length],
        basePace: 0.56 + (slot / 8) * 0.28,
      });
      placeholderIdx += 1;
    }

    const playerEntry = {
      id: 'player',
      characterId: playerCharacter.id,
      name: playerCharacter.name.toUpperCase(),
      isCharacterRival: false,
      isPlayer: true,
    };

    const standings = [playerEntry, ...rivalRoster].map((entry) => ({
      id: entry.id,
      name: entry.name,
      isPlayer: entry.isPlayer,
      characterId: entry.characterId,
      points: 0,
    }));

    this.state = {
      active: true,
      eliminated: false,
      completed: false,
      currentRound: 0,
      trackOrder: [...CHAMPIONSHIP_TRACK_ORDER],
      roster: rivalRoster,
      standings,
      history: [],
    };

    return this.state;
  }

  getCurrentTrackId() {
    return this.state.trackOrder[this.state.currentRound] || CHAMPIONSHIP_TRACK_ORDER[0];
  }

  getCurrentTrackConfig() {
    return getTrackById(this.getCurrentTrackId());
  }

  getCurrentDifficulty() {
    return getChampionshipDifficulty(this.state.currentRound);
  }

  getTotalRounds() {
    return this.state.trackOrder.length;
  }

  isLastRound() {
    return this.state.currentRound >= this.state.trackOrder.length - 1;
  }

  /**
   * Registra o resultado de uma etapa, soma os pontos (POINTS_BY_POSITION) para todos
   * os 10 participantes em championshipState.standings e aplica o corte do Top 4.
   */
  recordRoundResult(track, raceStandings, playerPosition, isTimeOver = false) {
    const pointsById = new Map();
    const list = Array.isArray(raceStandings) ? raceStandings : [];

    list.forEach((entry, idx) => {
      const pts = POINTS_BY_POSITION[idx] ?? 0;
      const key = entry.isPlayer ? 'player' : entry.racerId || entry.name;
      pointsById.set(key, pts);
    });

    for (const row of this.state.standings) {
      const earned = pointsById.get(row.id) ?? pointsById.get(row.name) ?? 0;
      row.points += earned;
    }

    this.state.standings.sort((a, b) => b.points - a.points || (a.isPlayer ? -1 : 1));

    const pointsEarned = POINTS_BY_POSITION[Math.max(0, playerPosition - 1)] ?? 0;
    const qualified = !isTimeOver && playerPosition <= CHAMPIONSHIP_QUALIFY_MAX_POS;
    const isFinalRound = this.isLastRound();

    if (!qualified) {
      this.state.eliminated = true;
    } else if (isFinalRound) {
      this.state.completed = true;
    }

    const standingsWithPos = this.state.standings.map((s, idx) => ({ position: idx + 1, ...s }));
    const champion = standingsWithPos[0] || null;
    const playerStanding = standingsWithPos.find((s) => s.isPlayer) || null;
    const nextTrackId = !isFinalRound ? this.state.trackOrder[this.state.currentRound + 1] : null;
    const nextTrack = nextTrackId ? getTrackById(nextTrackId) : null;

    const record = {
      round: this.state.currentRound + 1,
      totalRounds: this.state.trackOrder.length,
      trackId: track.id,
      trackName: track.name,
      nextTrackId,
      nextTrackName: nextTrack ? nextTrack.name : null,
      playerPosition,
      playerOverallPosition: playerStanding ? playerStanding.position : playerPosition,
      playerTotalPoints: playerStanding ? playerStanding.points : pointsEarned,
      champion,
      pointsEarned,
      qualified,
      eliminated: !qualified,
      isFinalRound,
      isTimeOver,
    };

    this.state.history.push(record);
    return {
      ...record,
      standings: standingsWithPos,
    };
  }

  advanceRound() {
    if (this.isLastRound() || this.state.eliminated) return null;
    this.state.currentRound += 1;
    return this.getCurrentTrackId();
  }
}
