import { getEscapeJettyUnlockSeconds } from './maps.ts';
import type { ActiveTaskProgress, BoxHuntPhase, ChallengeRule, MapDefinition, PlayerRole } from './types.ts';

export interface TaskEvalMetrics {
  elapsedTime: number;
  checkpointsLit: number;
  checkpointsTotal: number;
  hidersCaught: number;
  hidersTotal: number;
  alertsTriggered: number;
  bonusCollected: boolean;
  usedSpotIds: string[];
  visitedZoneIds: string[];
  bellsRung: number;
  pebblesThrown: number;
  elaneersUsed: number;
  roostersDisturbed: number;
  spotsInspected: number;
  escapedBase: boolean;
  flagHoisted: boolean;
  flagsReclaimed?: number;
  boxesPlaced?: number;
  boxesFound?: number;
  boxesTotal?: number;
  boxHuntPhase?: BoxHuntPhase;
  rescuesCount?: number;
  frozenHidersCount?: number;
  isFrozen?: boolean;
}

function evaluateSingleChallenge(
  rule: ChallengeRule,
  map: MapDefinition,
  m: TaskEvalMetrics,
  roundFinished: boolean,
  victory: boolean,
): ActiveTaskProgress {
  switch (rule.type) {
    case 'ESCAPE': {
      const done = m.escapedBase || (roundFinished && victory);
      if (map.gameMode === 'HIDE_SURVIVAL') {
        const unlockAfter = getEscapeJettyUnlockSeconds(map);
        const secsToJetty = Math.max(0, Math.ceil(unlockAfter - m.elapsedTime));
        return {
          id: rule.id,
          label: rule.label,
          progressText: done
            ? 'Done'
            : secsToJetty > 0
              ? `Jetty in ${secsToJetty}s`
              : 'Jetty Open',
          completed: done,
        };
      }
      return {
        id: rule.id,
        label: rule.label,
        progressText: done
          ? 'Done'
          : `${m.checkpointsLit}/${m.checkpointsTotal} Lamps`,
        completed: done,
      };
    }
    case 'GHOST': {
      const failed = m.alertsTriggered > 0;
      const done = !failed && roundFinished && victory;
      return {
        id: rule.id,
        label: rule.label,
        progressText: failed ? `Failed (${m.alertsTriggered})` : done ? 'Done' : '0 Alerts',
        completed: done,
        failed,
      };
    }
    case 'PAR_TIME': {
      const limit = rule.parSeconds ?? map.parTimeSeconds;
      const failed = m.elapsedTime > limit;
      const done = !failed && roundFinished && victory;
      return {
        id: rule.id,
        label: rule.label,
        progressText: failed
          ? `Over (${Math.floor(m.elapsedTime)}s)`
          : done
            ? 'Done'
            : `${Math.max(0, Math.ceil(limit - m.elapsedTime))}s left`,
        completed: done,
        failed,
      };
    }
    case 'BONUS_ITEM': {
      return {
        id: rule.id,
        label: rule.label,
        progressText: m.bonusCollected ? 'Done' : '0/1',
        completed: m.bonusCollected,
      };
    }
    case 'MASTER_HIDER': {
      const target = rule.targetCount ?? 3;
      const cur = Math.min(target, m.usedSpotIds.length);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'VISIT_ZONE': {
      const zones = rule.targetZones ?? [];
      const visited = zones.filter((z) => m.visitedZoneIds.includes(z.id)).length;
      const target = zones.length || 1;
      return {
        id: rule.id,
        label: rule.label,
        progressText: visited >= target ? 'Done' : `${visited}/${target}`,
        completed: visited >= target,
      };
    }
    case 'RING_BELL': {
      const target = rule.targetCount ?? 1;
      const cur = Math.min(target, m.bellsRung);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'SPECIFIC_SPOTS': {
      const spots = rule.targetSpotIds ?? [];
      const target = rule.targetCount ?? spots.length;
      const cur = Math.min(
        target,
        spots.filter((id) => m.usedSpotIds.includes(id)).length,
      );
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'USE_ELANEER': {
      const target = rule.targetCount ?? 1;
      const cur = Math.min(target, m.elaneersUsed);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'TOSS_PEBBLES': {
      const target = rule.targetCount ?? 2;
      const cur = Math.min(target, m.pebblesThrown);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'NO_ROOSTER': {
      const failed = m.roostersDisturbed > 0;
      const done = !failed && roundFinished && victory;
      return {
        id: rule.id,
        label: rule.label,
        progressText: failed ? `Alerted (${m.roostersDisturbed})` : done ? 'Done' : 'Quiet',
        completed: done,
        failed,
      };
    }
    case 'CATCH_ALL': {
      const done = m.hidersTotal > 0 && m.hidersCaught >= m.hidersTotal;
      return {
        id: rule.id,
        label: rule.label,
        progressText: done ? 'Done' : `${m.hidersCaught}/${m.hidersTotal}`,
        completed: done,
      };
    }
    case 'INSPECT_SPOTS': {
      const target = rule.targetCount ?? 2;
      const cur = Math.min(target, m.spotsInspected);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'SEEKER_FAST': {
      const limit = rule.parSeconds ?? 80;
      const failed = m.elapsedTime > limit;
      const done = !failed && roundFinished && victory;
      return {
        id: rule.id,
        label: rule.label,
        progressText: failed
          ? `Over (${Math.floor(m.elapsedTime)}s)`
          : done
            ? 'Done'
            : `${Math.max(0, Math.ceil(limit - m.elapsedTime))}s left`,
        completed: done,
        failed,
      };
    }
    case 'PROTECT_LAMPS': {
      const failed = m.checkpointsLit >= m.checkpointsTotal;
      const done = !failed && roundFinished && victory;
      return {
        id: rule.id,
        label: rule.label,
        progressText: failed
          ? 'All Lit'
          : done
            ? 'Done'
            : `${m.checkpointsTotal - m.checkpointsLit} Safe`,
        completed: done,
        failed,
      };
    }
    case 'PATROL_ZONES': {
      const zones = rule.targetZones ?? [];
      const visited = zones.filter((z) => m.visitedZoneIds.includes(z.id)).length;
      const target = zones.length || 1;
      return {
        id: rule.id,
        label: rule.label,
        progressText: visited >= target ? 'Done' : `${visited}/${target}`,
        completed: visited >= target,
      };
    }
    case 'HOIST_FLAG': {
      return {
        id: rule.id,
        label: rule.label,
        progressText: m.flagHoisted ? 'Hoisted' : '0/1',
        completed: m.flagHoisted,
      };
    }
    case 'GUARD_FLAG': {
      const failed = m.flagHoisted;
      const done = !failed && roundFinished && victory;
      return {
        id: rule.id,
        label: rule.label,
        progressText: failed ? 'Hoisted' : done ? 'Done' : 'Guarded',
        completed: done,
        failed,
      };
    }
    case 'RECLAIM_FLAG': {
      const target = rule.targetCount ?? 1;
      const cur = Math.min(target, m.flagsReclaimed ?? 0);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'HIDE_BOXES': {
      const target = rule.targetCount ?? m.boxesTotal ?? 4;
      const cur = Math.min(target, m.boxesPlaced ?? 0);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'FIND_BOXES': {
      const target = rule.targetCount ?? m.boxesTotal ?? 4;
      const cur = Math.min(target, m.boxesFound ?? 0);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'PROTECT_BOXES': {
      const total = m.boxesTotal ?? 4;
      const found = m.boxesFound ?? 0;
      const failed = found >= total;
      const done = !failed && roundFinished && victory;
      return {
        id: rule.id,
        label: rule.label,
        progressText: failed ? 'All Found' : done ? 'Done' : `${Math.max(0, total - found)} Hidden`,
        completed: done,
        failed,
      };
    }
    case 'FREEZE_SURVIVE': {
      const done = roundFinished && victory;
      return {
        id: rule.id,
        label: rule.label,
        progressText: done ? 'Escaped' : m.isFrozen ? 'Frozen' : 'Unfrozen',
        completed: done,
      };
    }
    case 'UNFREEZE_TEAMMATES': {
      const target = rule.targetCount ?? 1;
      const cur = Math.min(target, m.rescuesCount ?? 0);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
    case 'FREEZE_COUNT': {
      const target = rule.targetCount ?? m.hidersTotal ?? 4;
      const cur = Math.min(target, m.frozenHidersCount ?? m.hidersCaught);
      return {
        id: rule.id,
        label: rule.label,
        progressText: cur >= target ? 'Done' : `${cur}/${target}`,
        completed: cur >= target,
      };
    }
  }
}

export function evaluateMapTasks(
  map: MapDefinition,
  role: PlayerRole,
  metrics: TaskEvalMetrics,
  roundFinished = false,
  victory = false,
): { tasks: ActiveTaskProgress[]; completedIds: string[] } {
  const roleRules = map.challenges.filter((ch) => ch.role === role);
  const tasks = roleRules.map((rule) =>
    evaluateSingleChallenge(rule, map, metrics, roundFinished, victory),
  );
  const completedIds = tasks.filter((t) => t.completed).map((t) => t.id);
  return { tasks, completedIds };
}
