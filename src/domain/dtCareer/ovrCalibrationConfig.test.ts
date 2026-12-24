import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Match, Player, Team } from '../../types/tournament';
import {
  computeAutoBalancedOvrConfig,
  computeOvrDistributionSummary,
  DEFAULT_OVR_CALIBRATION_CONFIG,
  normalizeOvrCalibrationConfig,
  validateOvrCalibrationConfig,
} from './ovrCalibrationConfig';
import { buildDisciplineUniverse, recalibrateCareerSaveOvrs } from './clubValuation';
import { createNewCareerState } from './seasonEngine';

describe('ovrCalibrationConfig', () => {
  it('normalizes out-of-range bounds, weights, and manual overrides safely', () => {
    const normalized = normalizeOvrCalibrationConfig({
      revision: -5,
      divisions: {
        div1: { minFloor: 99, nonTotyMax: 50, ufroMin: 90, ufroMax: 70, totyMin: 88, totyMax: 60 },
        div2: { minFloor: 10, nonTotyMax: 120, ufroMin: 10, ufroMax: 200, totyMin: 10, totyMax: 200 },
        div3: DEFAULT_OVR_CALIBRATION_CONFIG.divisions.div3,
      },
      weights: {
        goalsWeight: 5,
        stageWeight: -2,
        totyVotesWeight: 1.337,
        ufroSelectionWeight: Number.NaN,
        squadSpread: 0.5,
      },
      manualOverrides: {
        'p-valid': { ovr: 84, potential: 70 }, // potential must be clamped >= ovr
        'p-bad-low': { ovr: 20 },
        'bad id with spaces': { ovr: 80 },
      },
    });

    assert.equal(normalized.revision, 0);
    assert.ok(normalized.divisions.div1.nonTotyMax >= normalized.divisions.div1.minFloor + 4);
    assert.ok(normalized.divisions.div1.ufroMax >= normalized.divisions.div1.ufroMin);
    assert.ok(normalized.divisions.div1.totyMax >= normalized.divisions.div1.totyMin);
    assert.equal(normalized.divisions.div2.minFloor, 40);
    assert.equal(normalized.divisions.div2.nonTotyMax, 95);
    assert.equal(normalized.weights.goalsWeight, 2);
    assert.equal(normalized.weights.stageWeight, 0);
    assert.equal(normalized.weights.totyVotesWeight, 1.34);
    assert.equal(normalized.weights.ufroSelectionWeight, 1);
    assert.equal(normalized.weights.squadSpread, 0.5);
    assert.deepEqual(normalized.manualOverrides['p-valid'], { ovr: 84, potential: 84 });
    assert.equal(normalized.manualOverrides['p-bad-low'], undefined);
    assert.equal(normalized.manualOverrides['bad id with spaces'], undefined);
  });

  it('validates payloads strictly on save', () => {
    assert.equal(validateOvrCalibrationConfig(null).ok, false);
    assert.equal(validateOvrCalibrationConfig([]).ok, false);
    assert.equal(validateOvrCalibrationConfig({ manualOverrides: [] }).ok, false);

    const okRes = validateOvrCalibrationConfig({
      revision: 2,
      divisions: DEFAULT_OVR_CALIBRATION_CONFIG.divisions,
      weights: DEFAULT_OVR_CALIBRATION_CONFIG.weights,
      manualOverrides: { 'p-1': { ovr: 88, potential: 92 } },
    });
    assert.equal(okRes.ok, true);
  });

  it('supports presets and adaptive auto-balancing while optionally keeping manual overrides', () => {
    const withOverride = {
      ...DEFAULT_OVR_CALIBRATION_CONFIG,
      revision: 3,
      manualOverrides: { 'p-custom': { ovr: 91, potential: 94 } },
    };

    const compact = computeAutoBalancedOvrConfig(withOverride, {
      presetId: 'compacto',
      clearManualOverrides: false,
    });
    assert.equal(compact.divisions.div1.minFloor, 70);
    assert.equal(compact.manualOverrides['p-custom']?.ovr, 91);

    const adaptiveCleared = computeAutoBalancedOvrConfig(withOverride, {
      clearManualOverrides: true,
      observedOvrs: [52, 58, 65, 72, 85, 93],
    });
    assert.equal(Object.keys(adaptiveCleared.manualOverrides).length, 0);
    assert.ok(adaptiveCleared.divisions.div1.totyMax - adaptiveCleared.divisions.div1.minFloor <= 22);
    assert.ok(adaptiveCleared.weights.squadSpread < 1);
  });

  it('computes accurate OVR distribution summary and buckets', () => {
    const summary = computeOvrDistributionSummary([62, 67, 71, 74, 78, 82, 88]);
    assert.equal(summary.count, 7);
    assert.equal(summary.min, 62);
    assert.equal(summary.max, 88);
    assert.equal(summary.spread, 26);
    assert.equal(summary.median, 74);
    assert.equal(summary.buckets.reduce((acc, b) => acc + b.count, 0), 7);
  });

  it('applies manual overrides and revision-based recalibration in clubValuation', () => {
    const teams: Team[] = [
      {
        id: 't-1',
        nombre: 'Alpha FC',
        sigla: 'ALP',
        disciplineId: 'f7-h-1',
        carrera: 'Ingeniería',
        facultad: 'FICA',
        groupName: 'Grupo A',
      },
      {
        id: 't-2',
        nombre: 'Beta FC',
        sigla: 'BET',
        disciplineId: 'f7-h-1',
        carrera: 'Medicina',
        facultad: 'FMed',
        groupName: 'Grupo A',
      },
    ];

    const realPlayers: Player[] = [
      {
        id: 'p-manual',
        teamId: 't-1',
        disciplineId: 'f7-h-1',
        dorsal: 10,
        posicion: 'Delantero',
        nombre: 'Diego',
        apellidoPaterno: 'Manual',
        apellidoMaterno: '',
        carrera: 'Ingeniería',
        facultad: 'FICA',
        rut: '',
        numeroMatricula: '',
        correoInstitucional: '',
        nivelAcademico: 'Pregrado',
        fechaNacimiento: '2004-05-10',
        fotografia: '',
        esSeleccionadoUfro: false,
        stats: {
          partidosJugados: 2,
          goles: 0,
          asistencias: 0,
          tarjetasAmarillas: 0,
          tarjetasRojas: 0,
          puntos: 0,
          rebotes: 0,
          triples: 0,
          faltas: 0,
          aces: 0,
          bloqueos: 0,
        },
      },
    ];

    const baseUniverse = buildDisciplineUniverse('f7-h', teams, realPlayers, [] as Match[]);
    const baseCareer = createNewCareerState({
      managerName: 'DT Test',
      gender: 'Masculino',
      career: 'Ingeniería',
      facultad: 'FICA',
      disciplineGroup: 'f7-h',
      clubs: baseUniverse.clubs,
      players: baseUniverse.players,
      selectedClubId: 't-1',
    });

    const ovrConfig = normalizeOvrCalibrationConfig({
      revision: 4,
      divisions: DEFAULT_OVR_CALIBRATION_CONFIG.divisions,
      weights: DEFAULT_OVR_CALIBRATION_CONFIG.weights,
      manualOverrides: {
        'p-manual': { ovr: 92, potential: 95 },
      },
    });

    const recalibrated = recalibrateCareerSaveOvrs(baseCareer, teams, realPlayers, [] as Match[], {
      ovrConfig,
    });
    const updatedPlayer = recalibrated.players.find((p) => p.id === 'p-manual')!;
    assert.equal(updatedPlayer.ovr, 92);
    assert.equal(updatedPlayer.potential, 95);
    assert.equal(recalibrated.ovrConfigRevision, 4);

    // Calling again with identical revision must be a no-op returning the same reference
    const noOp = recalibrateCareerSaveOvrs(recalibrated, teams, realPlayers, [] as Match[], {
      ovrConfig,
    });
    assert.equal(noOp, recalibrated);
  });
});
