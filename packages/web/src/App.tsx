import React, { useEffect, useState } from 'react';
import type { StudioLanguage, StudioSettings } from '@studio/shared';
import {
  StudioLangProvider,
  getStudioLang,
  setStudioLang,
} from './studio/i18n.js';
import {
  StudioCanvas,
  type CameraCommand,
  type ClubCommandKind,
  type IdleActorSelection,
  type PetCommandKind,
  type PetSelection,
  type SelectedEntity,
} from './studio/StudioCanvas.js';
import { STUDIO_PETS, getPetTreatMeta, type PetId } from './studio/pet-sprites.js';
import { paceSceneAnimations, useScenePace } from './studio/scene-pacing.js';
import type { AreaGatherMode, DollhouseArea, DollhouseFloor } from './studio/dollhouse-scene.js';
import {
  SOUVENIR_DEFS,
  SOUVENIR_STORAGE_KEY,
  earnSouvenir,
  loadSouvenirs,
  type SouvenirId,
} from './studio/souvenirs.js';
import { SouvenirsModal } from './components/SouvenirsModal.js';
import { studioAudio } from './studio/audio.js';
import type { CrossPetPose } from './studio/crosspet-sprites.js';
import { getSignatureActionsForCharacter } from './studio/crosspet-lore.js';
import {
  loadLoungeStats,
  recordLoungeStat,
  resolveLoungeStickerMedia,
  saveLoungeStats,
  type LoungeActionKind,
  type LoungeAnticStats,
} from './studio/lounge-antics.js';
import { useStudioConnection } from './hooks/useStudioConnection.js';
import { TopHud } from './components/TopHud.js';
import { getAtmosphereOverlay } from './studio/atmosphere.js';
import { BottomDock, type ActiveModal } from './components/BottomDock.js';
import { EmployeeDrawer } from './components/EmployeeDrawer.js';
import { BossOfficeModal } from './components/BossOfficeModal.js';
import { ProjectMonitorDrawer } from './components/ProjectMonitorDrawer.js';
import { CustomizeModal } from './components/CustomizeModal.js';
import { LoungeTheaterPopup, type LoungeTheaterScene } from './components/LoungeTheaterPopup.js';

export const App: React.FC = () => {
  const pace = useScenePace();
  const viewportRef = React.useRef<HTMLElement | null>(null);
  const { snapshot, connected, error, mcpState, apiCall, queryApi } = useStudioConnection();
  const [localLang, setLocalLang] = useState<StudioLanguage>(() => getStudioLang());
  const activeLang: StudioLanguage = snapshot?.settings.language ?? localLang;
  const isEn = activeLang === 'en';
  const t = (zh: string, en: string) => (isEn ? en : zh);

  useEffect(() => {
    setStudioLang(activeLang);
  }, [activeLang]);

  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [loungeTarget, setLoungeTarget] = useState<IdleActorSelection | null>(null);
  const [petTarget, setPetTarget] = useState<PetSelection | null>(null);
  const [movedPetsCount, setMovedPetsCount] = useState(0);
  const [petCommand, setPetCommand] = useState<{
    seq: number;
    kind: PetCommandKind;
    petId?: PetId;
  } | null>(null);
  const [anticCommand, setAnticCommand] = useState<{
    seq: number;
    kind: LoungeActionKind;
    targetKey?: string;
  } | null>(null);
  const [clubCommand, setClubCommand] = useState<{
    seq: number;
    kind: ClubCommandKind;
    targetKey?: string;
  } | null>(null);
  const [clubAttendance, setClubAttendance] = useState<AreaGatherMode>('auto');
  const [areaCounts, setAreaCounts] = useState<Record<DollhouseArea, number>>({
    main: 0,
    roof: 0,
    club: 0,
    dorm: 0,
  });
  const [grabbingActor, setGrabbingActor] = useState<{
    actorKey: string;
    actorName: string;
    hoverDropFloor: string | null;
  } | null>(null);
  const [souvenirs, setSouvenirs] = useState<SouvenirId[]>(() => loadSouvenirs(false));
  const souvenirsRef = React.useRef<SouvenirId[]>(souvenirs);
  souvenirsRef.current = souvenirs;
  const [loungeStats, setLoungeStats] = useState<LoungeAnticStats>(() => loadLoungeStats(false));
  const loungeStatsRef = React.useRef<LoungeAnticStats>(loungeStats);
  loungeStatsRef.current = loungeStats;
  const migratedFunStatsRef = React.useRef(false);
  const [theaterScene, setTheaterScene] = useState<LoungeTheaterScene | null>(null);
  const theaterSeqRef = React.useRef(0);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [bossInitialTab, setBossInitialTab] = useState<'dispatch' | 'queue' | 'approvals' | 'routing'>('dispatch');
  const prevAttentionRef = React.useRef<number>(0);
  const [resetCameraSeq, setResetCameraSeq] = useState(0);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand | null>(null);
  const [activeFloor, setActiveFloor] = useState<DollhouseFloor>(0);
  const [zoomPct, setZoomPct] = useState(78);
  const [showLegend, setShowLegend] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.funStats) {
      const serverSouv = snapshot.funStats.souvenirs;
      const serverLounge = snapshot.funStats.lounge;

      if (!snapshot.isDemo && !migratedFunStatsRef.current) {
        migratedFunStatsRef.current = true;
        const localSouv = loadSouvenirs(false);
        const localLounge = loadLoungeStats(false);
        const hasMissingSouv = localSouv.some((id) => !serverSouv.includes(id));
        const hasHigherCount =
          localLounge.caughtCount > serverLounge.caughtCount ||
          localLounge.bonkCount > serverLounge.bonkCount ||
          localLounge.whipCount > serverLounge.whipCount ||
          localLounge.coaxCount > serverLounge.coaxCount ||
          localLounge.rallyCount > serverLounge.rallyCount;
        if (hasMissingSouv || hasHigherCount) {
          void apiCall('/api/fun-stats', {
            method: 'POST',
            body: JSON.stringify({
              merge: { souvenirs: localSouv, lounge: localLounge },
            }),
          }).catch(() => {});
        }
      }

      souvenirsRef.current = serverSouv;
      setSouvenirs(serverSouv);
      loungeStatsRef.current = serverLounge;
      setLoungeStats(serverLounge);

      if (!snapshot.isDemo) {
        saveLoungeStats(serverLounge);
        try {
          if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(SOUVENIR_STORAGE_KEY, JSON.stringify(serverSouv));
          }
        } catch {
          // Ignore storage quota or opaque-origin sandbox restrictions
        }
      }
      return;
    }

    const nextSouv = loadSouvenirs(snapshot.isDemo);
    souvenirsRef.current = nextSouv;
    setSouvenirs(nextSouv);
    const nextStats = loadLoungeStats(snapshot.isDemo);
    loungeStatsRef.current = nextStats;
    setLoungeStats(nextStats);
  }, [snapshot?.isDemo, snapshot?.funStats, apiCall]);

  const tryEarnSouvenir = (id: SouvenirId): { added: boolean; note: string | null } => {
    const isDemo = Boolean(snapshot?.isDemo);
    const res = earnSouvenir(souvenirsRef.current, id, isDemo);
    if (res.added) {
      souvenirsRef.current = res.next;
      setSouvenirs(res.next);
      void apiCall('/api/fun-stats', {
        method: 'POST',
        body: JSON.stringify({ earnSouvenir: id }),
      }).catch(() => {});
      return {
        added: true,
        note: `📖 点亮纪念章：${res.def.icon} ${res.def.title} (${res.next.length}/${SOUVENIR_DEFS.length})`,
      };
    }
    return { added: false, note: null };
  };

  const handleEarnSouvenir = (id: SouvenirId) => {
    const res = tryEarnSouvenir(id);
    if (res.added && res.note) {
      showToast(res.note);
    }
  };

  const recordStatSafe = (kind: 'catch' | LoungeActionKind) => {
    if (kind === 'noodle_dance' || kind === 'signature' || kind === 'pair_chat') {
      return;
    }
    const isDemo = Boolean(snapshot?.isDemo);
    const next = recordLoungeStat(kind, loungeStatsRef.current, isDemo);
    loungeStatsRef.current = next;
    setLoungeStats(next);
    void apiCall('/api/fun-stats', {
      method: 'POST',
      body: JSON.stringify({ recordLounge: kind }),
    }).catch(() => {});
  };

  const issueCameraCommand = (kind: CameraCommand['kind'], floor?: DollhouseFloor) => {
    if (kind === 'floor' && floor !== undefined) setActiveFloor(floor);
    if (kind === 'reset') setActiveFloor(0);
    setCameraCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, floor }));
  };

  const triggerLoungeAction = (kind: LoungeActionKind, targetKey?: string) => {
    setAnticCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, targetKey }));
  };

  const triggerClubAction = (kind: ClubCommandKind, targetKey?: string) => {
    setClubCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, targetKey }));
  };

  const triggerPetAction = (kind: PetCommandKind, petId?: PetId) => {
    setPetCommand((prev) => ({ seq: (prev?.seq ?? 0) + 1, kind, petId }));
  };

  const handleFocusLive = () => {
    if (!snapshot || snapshot.metrics.activeAgentsCount <= 0) {
      showToast('ℹ️ 当前没有活跃中的真实员工可定位');
      return;
    }
    if ((snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && (activeFloor < 0 || activeFloor > 3)) {
      setActiveFloor(0);
    }
    issueCameraCommand('focus_live');
  };

  const callAllToClub = () => {
    triggerClubAction('call_all');
    issueCameraCommand('floor', -1);
  };

  const hasSnapshot = Boolean(snapshot);
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    return paceSceneAnimations(el, pace);
  }, [pace, hasSnapshot]);

  useEffect(() => {
    if (!snapshot) return;
    if (!snapshot.settings.showPet || !snapshot.settings.showDecorProps) {
      setPetTarget(null);
    }
  }, [snapshot?.settings.showPet, snapshot?.settings.showDecorProps]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!snapshot || activeModal !== null) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        setActiveFloor(0);
        setResetCameraSeq((n) => n + 1);
      } else if (key === 'f') {
        e.preventDefault();
        if (snapshot.metrics.activeAgentsCount > 0) {
          if ((snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && (activeFloor < 0 || activeFloor > 3)) {
            setActiveFloor(0);
          }
          issueCameraCommand('focus_live');
        }
      } else if ((snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse') {
        if (key === '4') issueCameraCommand('floor', 4);
        else if (key === '0' || key === 'm') issueCameraCommand('floor', 0);
        else if (key === '3') issueCameraCommand('floor', 3);
        else if (key === '2') issueCameraCommand('floor', 2);
        else if (key === '1') issueCameraCommand('floor', 1);
        else if (key === 'b') issueCameraCommand('floor', -1);
        else if (key === 'd') issueCameraCommand('floor', -2);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snapshot?.settings.sceneMode, snapshot?.metrics.activeAgentsCount, activeModal, activeFloor, hasSnapshot]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!theaterScene) return;
    const t = window.setTimeout(() => {
      setTheaterScene((curr) => (curr?.id === theaterScene.id ? null : curr));
    }, theaterScene.durationMs);
    return () => window.clearTimeout(t);
  }, [theaterScene?.id, theaterScene?.durationMs]);

  useEffect(() => {
    if (snapshot) {
      studioAudio.setMuted(snapshot.settings.muted);
    }
  }, [snapshot?.settings.muted]);

  useEffect(() => {
    if (!snapshot) return;
    const count = snapshot.metrics.attentionRequiredCount;
    if (count > prevAttentionRef.current) {
      studioAudio.playTone('alert');
    }
    prevAttentionRef.current = count;
  }, [snapshot?.metrics.attentionRequiredCount]);

  useEffect(() => {
    if (!loungeTarget || !snapshot) return;
    const rosterEmp = snapshot.roster.find((r) => r.id === loungeTarget.rosterId);
    const bound = rosterEmp?.boundAgentId
      ? snapshot.agents.find((a) => a.id === rosterEmp.boundAgentId)
      : undefined;
    if (!rosterEmp || (bound && (bound.isLive || bound.workState !== 'idle'))) {
      setLoungeTarget(null);
    }
  }, [snapshot, loungeTarget]);

  const handleUpdateSettings = async (patch: Partial<StudioSettings>) => {
    if (patch.language) {
      setLocalLang(patch.language);
      setStudioLang(patch.language);
    }
    if (patch.sceneMode && patch.sceneMode !== 'dollhouse') {
      setActiveFloor(0);
    }
    try {
      await apiCall('/api/settings', { method: 'POST', body: JSON.stringify(patch) });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('更新设置失败', 'Failed to update settings'));
    }
  };

  const handleCustomizeRoster = async (
    id: string,
    patch: Record<string, unknown>,
    successMsg: string,
  ): Promise<boolean> => {
    try {
      await apiCall(`/api/roster/${encodeURIComponent(id)}`, {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      showToast(successMsg);
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : '员工换装或档案更新失败');
      return false;
    }
  };

  const isNightShell = snapshot
    ? getAtmosphereOverlay(snapshot.settings.dayNightMode).isNight
    : false;

  if (!snapshot) {
    return (
      <div className="studio-viewport" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 40 }}>🏡</div>
        <div style={{ fontWeight: 800, fontSize: 18 }}>
          {t('正在启动 AI Agent Studio · 反重力版…', 'Starting AI Agent Studio · Antigravity…')}
        </div>
        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          {error
            ? t(`等待本地服务连接 (${error})`, `Waiting for local server (${error})`)
            : t('正在同步 Antigravity 真实会话状态', 'Syncing live Antigravity session state')}
        </div>
      </div>
    );
  }

  return (
    <StudioLangProvider lang={activeLang}>
    <main
      className={`studio-viewport${isNightShell ? ' is-night' : ''}${snapshot.settings.reducedMotion ? ' reduced-motion' : ''}`}
      ref={viewportRef}
    >
      <StudioCanvas
        snapshot={snapshot}
        selected={selected}
        onSelect={setSelected}
        resetCameraSeq={resetCameraSeq}
        cameraCommand={cameraCommand}
        activeFloor={activeFloor}
        onRequestFloor={(fl) => issueCameraCommand('floor', fl)}
        onZoomChange={setZoomPct}
        anticCommand={anticCommand}
        clubCommand={clubCommand}
        petCommand={petCommand}
        onIdleSelect={setLoungeTarget}
        onPetSelect={setPetTarget}
        onMovedPetsCountChange={setMovedPetsCount}
        onClubEvent={(msg) => showToast(msg)}
        onClubAttendanceChange={setClubAttendance}
        onAreaCountsChange={setAreaCounts}
        onGrabbingChange={setGrabbingActor}
        onOpenModalRequest={(m) => setActiveModal(m)}
        onEarnSouvenir={handleEarnSouvenir}
        onAnticTriggered={(evt) => {
          recordStatSafe(evt.kind);
          let souvenirNote: string | null = null;
          if (evt.kind === 'bonk') souvenirNote = tryEarnSouvenir('bonk').note;
          else if (evt.kind === 'whip') souvenirNote = tryEarnSouvenir('whip').note;
          else if (evt.kind === 'noodle_dance') souvenirNote = tryEarnSouvenir('dance').note;
          else if (evt.kind === 'coax') souvenirNote = tryEarnSouvenir('coax').note;
          else if (evt.kind === 'rally') souvenirNote = tryEarnSouvenir('rally').note;
          showToast(souvenirNote ? `${evt.message} · ${souvenirNote}` : evt.message);
          if (evt.kind === 'signature' || evt.kind === 'pair_chat') {
            return;
          }

          const sceneId = ++theaterSeqRef.current;
          const durationMs = evt.kind === 'whip' ? 6400 : evt.kind === 'coax' || evt.kind === 'catch' ? 4200 : 5200;
          const fallbackPoseMap: Record<Exclude<typeof evt.kind, 'signature' | 'pair_chat'>, CrossPetPose> = {
            bonk: 'dizzy',
            whip: 'swamped_left',
            noodle_dance: 'happy',
            rally: 'roll_call',
            catch: 'surprised',
            coax: 'coaxed',
          };
          const fallbackPose =
            evt.isDormBed && evt.kind === 'catch' ? 'sleeping' : fallbackPoseMap[evt.kind];
          const title =
            evt.isDormBed && evt.kind === 'catch'
              ? `${evt.actorName} · 躲进被窝`
              : evt.isDormBed && evt.kind === 'whip' && evt.partnerName
                ? `${evt.partnerName} 来宿舍叫 ${evt.actorName} 起床`
                : evt.isDormBed
                  ? `${evt.actorName} · 星梦宿舍小剧场`
                  : evt.kind === 'whip' && evt.partnerName
                    ? `${evt.partnerName} 正在鞭策 ${evt.actorName}`
                    : `${evt.actorName} · 休息区剧场`;

          setTheaterScene({
            id: sceneId,
            kind: evt.kind,
            title,
            subtitle: evt.message,
            actorName: evt.actorName,
            partnerName: evt.partnerName,
            targetCrosspetId: evt.targetCrosspetId,
            supervisorCrosspetId: evt.supervisorCrosspetId,
            slackingKind: evt.slackingKind,
            isDormBed: evt.isDormBed,
            fallbackPose,
            durationMs,
            mediaUrl: null,
            fileName: null,
            loading: true,
          });

          void resolveLoungeStickerMedia({
            action: evt.kind,
            target: evt.targetCrosspetId,
            supervisor: evt.supervisorCrosspetId,
            slackingKind: evt.slackingKind,
          }).then((res) => {
            setTheaterScene((curr) => {
              if (!curr || curr.id !== sceneId) return curr;
              return {
                ...curr,
                mediaUrl: res?.mediaUrl ?? null,
                fileName: res?.fileName ?? null,
                loading: false,
              };
            });
          });
        }}
      />

      <TopHud
        snapshot={snapshot}
        connected={connected}
        onSwitchProject={async (projectId) => {
          await apiCall('/api/projects/switch', { method: 'POST', body: JSON.stringify({ projectId }) });
        }}
        onToggleMode={async (mode) => {
          await apiCall('/api/mode', { method: 'POST', body: JSON.stringify({ mode }) });
          setSelected(null);
          setLoungeTarget(null);
          setPetTarget(null);
          showToast(
            mode === 'demo'
              ? t('已进入演示模式（完全隔离，不影响真实数据）', 'Demo mode enabled (isolated from live data)')
              : t('已切换回真实运行模式', 'Switched back to Live mode'),
          );
        }}
        onUpdateSettings={handleUpdateSettings}
        onFocusLive={handleFocusLive}
        onOpenAttention={() => {
          const hasUnresolvedApprovals = snapshot.approvals.some((a) => !a.resolved);
          if (hasUnresolvedApprovals) {
            setBossInitialTab('approvals');
            setActiveModal('boss');
          } else {
            setActiveModal('monitor');
          }
        }}
      />

      {showLegend && (
        <div className="legend-chip">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span>
              <strong>{t('操作提示：', 'Controls: ')}</strong>
              {t('拖动抓员工/萌宠 · 点空白拖视角 · 滚轮缩放', 'Drag staff/pets · Drag blank to pan · Scroll to zoom')}
            </span>
            <button
              type="button"
              aria-label={t('关闭操作提示', 'Dismiss tips')}
              onClick={() => setShowLegend(false)}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--ink-muted)',
                cursor: 'pointer',
                fontSize: 12,
                padding: '0 2px',
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          </div>
          <div style={{ marginTop: 3 }}>
            <span style={{ color: '#2F6653', fontWeight: 700 }}>{t('● 绿圈', '● Green')}</span>={t('真实运行', 'Live')} ·{' '}
            <span style={{ color: '#B87314', fontWeight: 700 }}>{t('● 琥珀圈', '● Amber')}</span>={t('演示运行', 'Demo')} ·{' '}
            {t('点击或拎起休息员工可互动', 'Click or drag idle staff to interact')}
          </div>
        </div>
      )}

      {(snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && (
        <nav
          className="floor-nav-pill"
          aria-label={t('浮岛楼层导航', 'Dollhouse floor navigation')}
          data-carrying={Boolean(grabbingActor)}
        >
          {([
            [4, '☁️', 'roof', areaCounts.roof, t('星愿天台花园（可拖入空闲员工或萌宠 · 快捷键 4）', '4F Starlight Roof Garden (Drop staff/pets · Key 4)')],
            [0, '🏛️', 'main', areaCounts.main, t('整栋浮岛主楼（可拖入空闲员工或萌宠 · 快捷键 M）', 'Main Dollhouse Building (Drop staff/pets · Key M)')],
          ] as Array<[DollhouseFloor, string, string, number, string]>).map(([fl, label, dropKey, cnt, tip]) => (
            <button
              key={fl}
              type="button"
              data-drop-floor={dropKey}
              data-drop-hover={grabbingActor?.hoverDropFloor === dropKey ? 'true' : undefined}
              title={tip}
              className={`cozy-btn ${fl === 0 ? (activeFloor >= 0 && activeFloor <= 3 ? 'primary' : '') : activeFloor === fl ? 'primary' : ''}`}
              style={{ padding: '5px 8px', justifyContent: 'center' }}
              onClick={() => issueCameraCommand('floor', fl)}
            >
              {label}
              <span className="floor-count-badge">{cnt}</span>
            </button>
          ))}
          {activeFloor >= 0 && activeFloor <= 3 && ([
            [3, '3F', t('3F 架构 / HQ / 情报', '3F Architecture / HQ / Research')],
            [2, '2F', t('2F 设计 / 开发 / 文档', '2F Design / Engineering / Docs')],
            [1, '1F', t('1F 测试 / 休息区 / 草坪', '1F QA / Café Lounge / Lawn')],
          ] as Array<[DollhouseFloor, string, string]>).map(([fl, label, tip]) => (
            <button
              key={fl}
              type="button"
              data-drop-floor={String(fl)}
              data-drop-hover={grabbingActor?.hoverDropFloor === String(fl) ? 'true' : undefined}
              title={tip}
              className={`cozy-btn ${activeFloor === fl ? 'primary' : ''}`}
              style={{ padding: '4px 7px', justifyContent: 'center', fontSize: 10.5 }}
              onClick={() => issueCameraCommand('floor', fl)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            data-drop-floor="club"
            data-drop-hover={grabbingActor?.hoverDropFloor === 'club' ? 'true' : undefined}
            title={t('B1 潮玩会所（电竞/乒乓/台球/健身 · 可拖入空闲员工或萌宠 · 快捷键 B）', 'B1 Recreation Club (Esports/Ping-Pong/Billiards/Gym · Key B)')}
            className={`cozy-btn ${activeFloor === -1 ? 'primary' : ''}`}
            style={{ padding: '5px 8px', justifyContent: 'center' }}
            onClick={() => issueCameraCommand('floor', -1)}
          >
            🎮<span className="floor-count-badge">{areaCounts.club}</span>
          </button>
          <button
            type="button"
            data-drop-floor="dorm"
            data-drop-hover={grabbingActor?.hoverDropFloor === 'dorm' ? 'true' : undefined}
            title={t('B2 星梦宿舍（午睡床铺/试衣镜/纪念柜 · 可拖入空闲员工或萌宠 · 快捷键 D）', 'B2 Starlight Dorm (Beds/Wardrobe/Souvenirs · Key D)')}
            className={`cozy-btn ${activeFloor === -2 ? 'primary' : ''}`}
            style={{ padding: '5px 8px', justifyContent: 'center' }}
            onClick={() => issueCameraCommand('floor', -2)}
          >
            🛏️<span className="floor-count-badge">{areaCounts.dorm}</span>
          </button>
          <button
            type="button"
            title={t('一键呼叫全部空闲员工来 B1 潮玩会所团建！', 'Call all idle staff to B1 Recreation Club!')}
            className={`cozy-btn ${clubAttendance === 'club' && activeFloor === -1 ? 'coral' : ''}`}
            style={{ padding: '5px 8px', justifyContent: 'center' }}
            onClick={callAllToClub}
          >
            🎉
          </button>
        </nav>
      )}

      <div className="zoom-pill" aria-label="缩放控制">
        <button
          type="button"
          className="cozy-btn"
          style={{ padding: '3px 8px' }}
          aria-label="缩小"
          onClick={() => issueCameraCommand('zoom_out')}
        >
          －
        </button>
        <span style={{ fontSize: 11, fontWeight: 800, minWidth: 38, textAlign: 'center' }}>
          {zoomPct}%
        </span>
        <button
          type="button"
          className="cozy-btn"
          style={{ padding: '3px 8px' }}
          aria-label="放大"
          onClick={() => issueCameraCommand('zoom_in')}
        >
          ＋
        </button>
      </div>

      {loungeTarget && !selected && (
        <div className="lounge-action-bar" role="toolbar" aria-label={t('休息区互动', 'Lounge interactions')}>
          <span className="lounge-target-pill">
            {(snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && activeFloor === -1
              ? t('🎮 潮玩对局：', '🎮 Club Match: ')
              : (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && activeFloor === 4
                ? t('☁️ 天台休闲：', '☁️ Roof Chill: ')
                : (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && activeFloor === -2
                  ? loungeTarget.isSleepingInDorm
                    ? t('🛏️ 躲进被窝：', '🛏️ Sleeping: ')
                    : t('🛏️ 宿舍休憩：', '🛏️ Dorm Rest: ')
                  : loungeTarget.phase === 'slacking'
                    ? t('🐟 抓到摸鱼：', '🐟 Slacking: ')
                    : t('🧋 休息待命：', '🧋 Standby: ')}
            <strong>{loungeTarget.name}</strong>
          </span>
          {(snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' && activeFloor === -1 ? (
            <>
              <button
                type="button"
                className="cozy-btn coral"
                onClick={() => triggerClubAction('cheer', loungeTarget.key)}
              >
                🔥 {t(`为 ${loungeTarget.name} 加油 (+2分)`, `Cheer ${loungeTarget.name} (+2)`)}
              </button>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerClubAction('rematch')}
              >
                🎲 {t('换对手开新局', 'Rematch')}
              </button>
            </>
          ) : (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' &&
            activeFloor === -2 &&
            loungeTarget.isSleepingInDorm ? (
            <>
              <button
                type="button"
                className="cozy-btn coral"
                onClick={() => triggerClubAction('dorm_coax', loungeTarget.key)}
              >
                💗 {t('轻拍哄睡', 'Tuck In')}
              </button>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerClubAction('dorm_snooze', loungeTarget.key)}
              >
                🌙 {t('再睡五分钟', '5 More Mins')}
              </button>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => {
                  triggerClubAction('dorm_wake', loungeTarget.key);
                  setLoungeTarget(null);
                }}
              >
                ⏰ {t('敲床叫醒', 'Wake Up')}
              </button>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => {
                  triggerClubAction('dorm_supervise', loungeTarget.key);
                  setLoungeTarget(null);
                }}
              >
                {loungeTarget.supervisorPreviewName
                  ? t(`💘 派${loungeTarget.supervisorPreviewName}叫起床`, `💘 Send ${loungeTarget.supervisorPreviewName}`)
                  : t('⚡ 督促起床', '⚡ Wake Call')}
              </button>
              <button type="button" className="cozy-btn" onClick={() => setActiveModal('customize')}>
                👗 {t('衣橱', 'Wardrobe')}
              </button>
            </>
          ) : (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' &&
            (activeFloor === 4 || activeFloor === -2) ? (
            <>
              <button
                type="button"
                className="cozy-btn coral"
                onClick={() => triggerClubAction('dorm_coax', loungeTarget.key)}
              >
                💗 {t('摸头夸夸', 'Head Pat')}
              </button>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerLoungeAction('pair_chat', loungeTarget.key)}
              >
                💬 {t('闲聊', 'Chat')}
              </button>
              {activeFloor === -2 && (
                <button type="button" className="cozy-btn" onClick={() => setActiveModal('customize')}>
                  👗 {t('打开衣橱', 'Wardrobe')}
                </button>
              )}
              <button
                type="button"
                className="cozy-btn"
                onClick={() => {
                  triggerClubAction('send_actor_main', loungeTarget.key);
                  setLoungeTarget(null);
                }}
              >
                🏛️ {t('送回主楼', 'Back to Main')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerLoungeAction('bonk', loungeTarget.key)}
              >
                🪵 {t('敲打', 'Bonk')}
              </button>
              <button
                type="button"
                className="cozy-btn coral"
                onClick={() => triggerLoungeAction('whip', loungeTarget.key)}
              >
                {loungeTarget.supervisorPreviewName
                  ? loungeTarget.heartTip
                    ? t(`💗 派${loungeTarget.supervisorPreviewName}反鞭策`, `💗 ${loungeTarget.supervisorPreviewName} Reverse`)
                    : t(`💘 派${loungeTarget.supervisorPreviewName}鞭策`, `💘 Send ${loungeTarget.supervisorPreviewName}`)
                  : t('⚡ 督工鞭策', '⚡ Supervise')}
              </button>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerLoungeAction('noodle_dance', loungeTarget.key)}
              >
                🍜 {t('泡面舞', 'Noodle Dance')}
              </button>
              {(() => {
                const sig = getSignatureActionsForCharacter(loungeTarget.crosspetId)[0];
                return (
                  <button
                    type="button"
                    className="cozy-btn"
                    onClick={() => triggerLoungeAction('signature', loungeTarget.key)}
                  >
                    {sig ? `${sig.icon} ${isEn ? sig.enLabel : sig.label}` : t('✨ 招牌动作', '✨ Signature')}
                  </button>
                );
              })()}
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerLoungeAction('coax', loungeTarget.key)}
              >
                🫧 {t('摸头安抚', 'Head Pat')}
              </button>
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerLoungeAction('pair_chat', loungeTarget.key)}
              >
                💬 {t('闲聊', 'Chat')}
              </button>
            </>
          )}
          <button
            type="button"
            className="cozy-btn"
            onClick={() => {
              const rid = loungeTarget.rosterId;
              setLoungeTarget(null);
              setSelected({ rosterId: rid, agentId: null });
            }}
          >
            📋 {t('档案与换装', 'Profile & Skin')}
          </button>
          <button
            type="button"
            className="cozy-btn"
            aria-label={t('收起休息区互动条', 'Close lounge bar')}
            onClick={() => setLoungeTarget(null)}
          >
            ✕
          </button>
        </div>
      )}

      {petTarget && !selected && !loungeTarget && (() => {
        const petDef = STUDIO_PETS.find((p) => p.id === petTarget.petId);
        const treatMeta = petDef ? getPetTreatMeta(petDef) : null;
        const hasLive = snapshot.metrics.activeAgentsCount > 0;
        return (
          <div className="lounge-action-bar" role="toolbar" aria-label={t('萌宠互动', 'Pet interactions')}>
            <span className="lounge-target-pill">
              🐾 <strong>{petTarget.name}</strong>
              <span style={{ opacity: 0.72, marginLeft: 5 }}>· {petTarget.areaLabel}</span>
            </span>
            {treatMeta && (
              <button
                type="button"
                className="cozy-btn coral"
                onClick={() => triggerPetAction('treat', petTarget.petId)}
              >
                {treatMeta.buttonLabel}
              </button>
            )}
            {hasLive && (
              <button
                type="button"
                className="cozy-btn primary"
                onClick={() => triggerPetAction('accompany_live', petTarget.petId)}
              >
                💼 {t('派去陪班', 'Accompany Worker')}
              </button>
            )}
            {petTarget.isMoved && (
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerPetAction('reset_one', petTarget.petId)}
              >
                🏡 {t('送回原位', 'Return Home')}
              </button>
            )}
            {movedPetsCount > 0 && (
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerPetAction('reset_all')}
              >
                🧹 {t(`全部归位 (${movedPetsCount})`, `Reset All (${movedPetsCount})`)}
              </button>
            )}
            <button
              type="button"
              className="cozy-btn"
              aria-label={t('收起萌宠互动条', 'Close pet bar')}
              onClick={() => setPetTarget(null)}
            >
              ✕
            </button>
          </div>
        );
      })()}

      {!loungeTarget &&
        !selected &&
        !petTarget &&
        (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' &&
        activeFloor === -1 && (
          <div className="lounge-action-bar" role="toolbar" aria-label={t('B1 潮玩会所互动', 'B1 Club controls')}>
            <span className="lounge-target-pill">
              🎮 <strong>{t('B1 潮玩会所', 'B1 Club')}</strong>
              {t('（纯本地娱乐 · 0 Token）', ' (Local Fun · 0 Token)')}
            </span>
            <button
              type="button"
              className={`cozy-btn ${clubAttendance === 'club' ? 'primary' : 'coral'}`}
              onClick={() => triggerClubAction('call_all')}
            >
              🎉 {t('全员来B1玩', 'All to B1')}
            </button>
            <button
              type="button"
              className="cozy-btn coral"
              onClick={() => triggerClubAction('cheer')}
            >
              📣 {t('随机加油必杀', 'Cheer Boost')}
            </button>
            <button
              type="button"
              className="cozy-btn"
              onClick={() => triggerClubAction('rematch')}
            >
              🎲 {t('换对手开新局', 'Rematch')}
            </button>
            {clubAttendance !== 'empty_club' && (
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerClubAction('send_home')}
              >
                🧹 {t('清空回主楼', 'Clear to Main')}
              </button>
            )}
            {clubAttendance !== 'auto' && (
              <button
                type="button"
                className="cozy-btn"
                onClick={() => triggerClubAction('auto_flow')}
              >
                🔄 {t('自由活动', 'Auto Flow')}
              </button>
            )}
            {snapshot.metrics.activeAgentsCount > 0 && (
              <button
                type="button"
                className="cozy-btn primary"
                onClick={() => issueCameraCommand('floor', 0)}
              >
                🟢 {t(`楼上 ${snapshot.metrics.activeAgentsCount} 人真实工作中 · 查看`, `${snapshot.metrics.activeAgentsCount} Live Upstairs · View`)}
              </button>
            )}
            <button
              type="button"
              className="cozy-btn"
              onClick={() => issueCameraCommand('floor', 0)}
            >
              🏛️ {t('回主楼', 'Main Building')}
            </button>
          </div>
        )}

      {!loungeTarget &&
        !selected &&
        !petTarget &&
        (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' &&
        activeFloor === 4 && (
          <div className="lounge-action-bar" role="toolbar" aria-label={t('星愿天台花园互动', '4F Roof Garden controls')}>
            <span className="lounge-target-pill">
              ☁️ <strong>{t('星愿天台花园', '4F Roof Garden')}</strong>
              {t('（纯本地休闲 · 0 Token）', ' (Local Chill · 0 Token)')}
            </span>
            <button
              type="button"
              className={`cozy-btn ${clubAttendance === 'roof' ? 'primary' : 'coral'}`}
              onClick={() => triggerClubAction('call_roof')}
            >
              ☀️ {t('屋顶派对（全员集合）', 'Roof Party (All Idle)')}
            </button>
            {clubAttendance !== 'auto' && (
              <button type="button" className="cozy-btn" onClick={() => triggerClubAction('auto_flow')}>
                🔄 {t('自由活动', 'Auto Flow')}
              </button>
            )}
            {snapshot.metrics.activeAgentsCount > 0 && (
              <button
                type="button"
                className="cozy-btn primary"
                onClick={() => issueCameraCommand('floor', 0)}
              >
                🟢 {t(`主楼 ${snapshot.metrics.activeAgentsCount} 人真实工作中 · 查看`, `${snapshot.metrics.activeAgentsCount} Live in Main · View`)}
              </button>
            )}
            <button type="button" className="cozy-btn" onClick={() => issueCameraCommand('floor', 0)}>
              🏛️ {t('回主楼', 'Main Building')}
            </button>
          </div>
        )}

      {!loungeTarget &&
        !selected &&
        !petTarget &&
        (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' &&
        activeFloor === -2 && (
          <div className="lounge-action-bar" role="toolbar" aria-label={t('B2 星梦宿舍互动', 'B2 Starlight Dorm controls')}>
            <span className="lounge-target-pill">
              🛏️ <strong>{t('B2 星梦宿舍', 'B2 Starlight Dorm')}</strong>
              {t('（纯本地休憩 · 0 Token）', ' (Local Rest · 0 Token)')}
            </span>
            <button
              type="button"
              className={`cozy-btn ${clubAttendance === 'dorm' ? 'primary' : 'coral'}`}
              onClick={() => triggerClubAction('call_dorm')}
            >
              💤 {t('集体午休（全员来睡）', 'Group Nap (All Idle)')}
            </button>
            <button type="button" className="cozy-btn" onClick={() => setActiveModal('customize')}>
              👗 {t('试衣镜衣橱', 'Wardrobe')}
            </button>
            <button type="button" className="cozy-btn" onClick={() => setActiveModal('souvenirs')}>
              📖 {t('浮岛纪念册', 'Souvenirs')} ({souvenirs.length}/{SOUVENIR_DEFS.length})
            </button>
            {clubAttendance !== 'auto' && (
              <button type="button" className="cozy-btn" onClick={() => triggerClubAction('auto_flow')}>
                🔄 {t('自由活动', 'Auto Flow')}
              </button>
            )}
            {snapshot.metrics.activeAgentsCount > 0 && (
              <button
                type="button"
                className="cozy-btn primary"
                onClick={() => issueCameraCommand('floor', 0)}
              >
                🟢 {t(`主楼 ${snapshot.metrics.activeAgentsCount} 人真实工作中 · 查看`, `${snapshot.metrics.activeAgentsCount} Live in Main · View`)}
              </button>
            )}
            <button type="button" className="cozy-btn" onClick={() => issueCameraCommand('floor', 0)}>
              🏛️ {t('回主楼', 'Main Building')}
            </button>
          </div>
        )}

      {!loungeTarget &&
        !selected &&
        !petTarget &&
        (snapshot.settings.sceneMode ?? 'isometric') === 'dollhouse' &&
        activeFloor >= 0 &&
        activeFloor <= 3 &&
        clubAttendance !== 'auto' && (
          <div className="lounge-action-bar" role="toolbar" aria-label={t('集结状态提示', 'Gather mode status')}>
            <span className="lounge-target-pill">
              {clubAttendance === 'main'
                ? t('🏛️ 全员主楼待命中', '🏛️ All idle staff in Main')
                : t('✨ 当前已手动召集到其他楼层', '✨ Idle staff gathered on another floor')}
            </span>
            <button type="button" className="cozy-btn" onClick={() => triggerClubAction('auto_flow')}>
              🔄 {t('恢复自由活动', 'Resume Auto Flow')}
            </button>
          </div>
        )}

      <BottomDock
        activeModal={activeModal}
        attentionCount={snapshot.metrics.attentionRequiredCount}
        souvenirCount={souvenirs.length}
        isDemo={snapshot.isDemo}
        onOpenModal={setActiveModal}
        onResetCamera={() => {
          setActiveFloor(0);
          setResetCameraSeq((n) => n + 1);
        }}
        onSnapshot={() => issueCameraCommand('snapshot')}
        onMegaphoneRally={() => triggerLoungeAction('rally')}
        onTriggerDemo={async (kind) => {
          await apiCall('/api/demo/trigger', { method: 'POST', body: JSON.stringify({ kind }) });
        }}
      />

      {selected && (
        <EmployeeDrawer
          selected={selected}
          snapshot={snapshot}
          loungeStats={loungeStats}
          onClose={() => setSelected(null)}
          onSelectAgent={(agentId) => {
            const ag = snapshot.agents.find((a) => a.id === agentId);
            setSelected({ rosterId: ag?.rosterEmployeeId ?? null, agentId });
          }}
          onCustomizeRoster={(id, patch) => handleCustomizeRoster(id, patch, '员工外观与档案已更新')}
          onLoungeAction={(kind, rosterId) => {
            setSelected(null);
            triggerLoungeAction(kind, `roster:${rosterId}`);
          }}
          onToast={showToast}
        />
      )}

      {activeModal === 'boss' && (
        <BossOfficeModal
          snapshot={snapshot}
          mcpState={mcpState}
          initialTab={bossInitialTab}
          onClose={() => {
            setActiveModal(null);
            setBossInitialTab('dispatch');
          }}
          onCreateTask={async (payload) => {
            const res = await apiCall('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
            return res?.task?.id ?? null;
          }}
          onDispatchTask={async (taskId) => {
            try {
              await apiCall(`/api/tasks/${encodeURIComponent(taskId)}/dispatch`, { method: 'POST' });
              showToast('已创建真实 Antigravity 会话并开始执行');
            } catch (err) {
              showToast(err instanceof Error ? err.message : '派发失败');
            }
          }}
          onCancelTask={async (taskId) => {
            await apiCall(`/api/tasks/${encodeURIComponent(taskId)}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'cancelled' }),
            });
          }}
          onDeleteTask={async (taskId) => {
            await apiCall(`/api/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' });
          }}
          onUpdateSettings={handleUpdateSettings}
          onUpdateRouting={async (policy) => {
            await apiCall('/api/model-routing', { method: 'PUT', body: JSON.stringify(policy) });
          }}
          onToast={showToast}
        />
      )}

      {activeModal === 'monitor' && (
        <ProjectMonitorDrawer
          snapshot={snapshot}
          queryApi={queryApi}
          onClose={() => setActiveModal(null)}
          onCreateProject={async (payload) => {
            await apiCall('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
          }}
          onSwitchProject={async (projectId) => {
            await apiCall('/api/projects/switch', { method: 'POST', body: JSON.stringify({ projectId }) });
          }}
          onArchiveProject={async (id, archived) => {
            await apiCall(`/api/projects/${encodeURIComponent(id)}/archive`, {
              method: 'POST',
              body: JSON.stringify({ archived }),
            });
          }}
          onToast={showToast}
        />
      )}

      {(activeModal === 'customize' || activeModal === 'achievements') && (
        <CustomizeModal
          mode={activeModal}
          snapshot={snapshot}
          loungeStats={loungeStats}
          souvenirCount={souvenirs.length}
          queryApi={queryApi}
          onClose={() => setActiveModal(null)}
          onOpenSouvenirs={() => setActiveModal('souvenirs')}
          onUpdateSettings={handleUpdateSettings}
          onCustomizeRoster={(id, patch) => handleCustomizeRoster(id, patch, '员工服饰已更新')}
          onSelectEmployee={(rosterId, boundAgentId) => setSelected({ rosterId, agentId: boundAgentId })}
        />
      )}

      {activeModal === 'souvenirs' && (
        <SouvenirsModal
          earnedIds={souvenirs}
          isDemo={snapshot.isDemo}
          onClose={() => setActiveModal(null)}
        />
      )}

      <LoungeTheaterPopup scene={theaterScene} onClose={() => setTheaterScene(null)} />

      {toast && (
        <div
          className="toast-banner"
          role="status"
          style={theaterScene ? { bottom: 324 } : undefined}
        >
          {toast}
        </div>
      )}
    </main>
    </StudioLangProvider>
  );
};
